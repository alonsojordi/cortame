-- Iteración 0: salones, pertenencias y aislamiento entre salones (RLS).
-- Requisitos: RNF-10, RNF-11, RNF-12, RNF-02, RF-02, RF-04.

-- ---------------------------------------------------------------------------
-- Schema privado `app`
-- ---------------------------------------------------------------------------
-- Aquí viven las funciones auxiliares de seguridad. No está en `api.schemas`
-- de config.jsonc, así que PostgREST no lo expone: no se puede llamar por HTTP
-- como RPC, solo desde políticas y SQL del servidor.
create schema if not exists app;

-- Las políticas RLS se evalúan con el rol de la petición; `authenticated`
-- necesita usage para poder resolver `app.has_role` dentro de ellas.
revoke all on schema app from public;
grant usage on schema app to authenticated;

-- ---------------------------------------------------------------------------
-- Roles dentro de un salón
-- ---------------------------------------------------------------------------
-- Enum en lugar de text: el conjunto es cerrado y así Postgres rechaza
-- cualquier valor no previsto sin depender de la validación en TypeScript.
create type public.membership_role as enum ('owner', 'staff', 'reception');

-- ---------------------------------------------------------------------------
-- updated_at automático
-- ---------------------------------------------------------------------------
-- security invoker (por defecto): no necesita privilegios extra, solo toca la
-- fila que ya se está escribiendo. search_path vacío para que no dependa de
-- objetos que un usuario pudiera colocar en otro schema.
create function app.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

revoke all on function app.set_updated_at() from public;

-- ---------------------------------------------------------------------------
-- Salones
-- ---------------------------------------------------------------------------
-- Los checks replican en BD las reglas de packages/core: la BD es la última
-- línea de defensa aunque el servidor ya valide con Zod.
create table public.salons (
  id uuid primary key default gen_random_uuid(),
  name text not null
    constraint salons_name_length check (char_length(name) between 1 and 120),
  slug text not null
    constraint salons_slug_key unique
    constraint salons_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
    constraint salons_slug_length check (char_length(slug) between 3 and 60),
  address text,
  -- Teléfono en formato E.164 (+34600111222). Opcional.
  phone text
    constraint salons_phone_e164 check (phone is null or phone ~ '^\+[1-9][0-9]{6,14}$'),
  -- Zona horaria IANA del salón: las fechas se guardan en UTC y se muestran aquí.
  time_zone text not null default 'Europe/Madrid',
  -- Idioma por defecto de comunicaciones del salón ('es', 'ca', ...).
  default_locale text not null default 'es',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.salons is 'Salón (peluquería o barbería). Raíz del aislamiento multi-salón.';

create trigger salons_set_updated_at
  before update on public.salons
  for each row execute function app.set_updated_at();

-- ---------------------------------------------------------------------------
-- Pertenencias usuario-salón
-- ---------------------------------------------------------------------------
-- Un usuario puede pertenecer a varios salones, una sola vez por salón.
-- on delete cascade: borrar el salón o la cuenta elimina la pertenencia y,
-- con ella, todo acceso (no quedan permisos huérfanos).
create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references public.salons (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.membership_role not null,
  created_at timestamptz not null default now(),
  constraint memberships_salon_user_key unique (salon_id, user_id)
);

comment on table public.memberships is 'Rol de cada usuario en cada salón. Base de todas las políticas RLS.';

-- app.has_role busca por (salon_id, user_id): lo cubre el índice único.
-- Este índice cubre "¿a qué salones pertenezco?" (selector de salón, cascadas).
create index memberships_user_id_idx on public.memberships (user_id);

-- ---------------------------------------------------------------------------
-- app.has_role: ¿el usuario actual tiene alguno de estos roles en el salón?
-- ---------------------------------------------------------------------------
-- security definer: lee memberships saltándose su propia RLS, lo que evita
-- recursión infinita al usarla en las políticas de memberships.
-- search_path = '' y nombres totalmente cualificados: nadie puede secuestrar
-- la resolución de nombres. `(select auth.uid())` se evalúa una vez por
-- consulta (initPlan) en lugar de una vez por fila.
-- stable: mismo resultado dentro de una consulta, Postgres puede cachearla.
create function app.has_role(
  p_salon uuid,
  p_roles public.membership_role[] default null
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    where m.salon_id = p_salon
      and m.user_id = (select auth.uid())
      and (p_roles is null or m.role = any (p_roles))
  );
$$;

-- Por defecto Postgres concede execute a public (incluido anon). Solo los
-- usuarios con sesión pueden evaluarla.
revoke all on function app.has_role(uuid, public.membership_role[]) from public;
revoke all on function app.has_role(uuid, public.membership_role[]) from anon;
grant execute on function app.has_role(uuid, public.membership_role[]) to authenticated;

-- ---------------------------------------------------------------------------
-- RLS: salons
-- ---------------------------------------------------------------------------
-- Sin políticas para un rol, RLS deniega todo: por defecto nadie ve nada.
alter table public.salons enable row level security;

-- anon no tiene nada que hacer con salones por ahora (la página pública de
-- reservas llegará con su propia vista/función). Quitar los grants además de
-- RLS da un "permission denied" explícito en vez de un resultado vacío.
revoke all on table public.salons from anon;

-- Cualquier miembro (owner, staff, reception) ve su salón.
create policy salons_select_members on public.salons
  for select to authenticated
  using (app.has_role(id));

-- Solo el owner edita los datos del salón. with check impide además que el
-- update deje la fila en un estado que ya no podría editar.
create policy salons_update_owner on public.salons
  for update to authenticated
  using (app.has_role(id, array['owner']::public.membership_role[]))
  with check (app.has_role(id, array['owner']::public.membership_role[]));

-- Sin políticas de insert ni delete: el alta de salón llegará en la
-- iteración 1 mediante una función que crea salón + membership owner a la vez.

-- ---------------------------------------------------------------------------
-- RLS: memberships
-- ---------------------------------------------------------------------------
alter table public.memberships enable row level security;

revoke all on table public.memberships from anon;

-- Los miembros ven el equipo de su salón (y solo de su salón).
create policy memberships_select_members on public.memberships
  for select to authenticated
  using (app.has_role(salon_id));

-- Solo el owner gestiona el equipo. with check en insert/update impide
-- crear o mover pertenencias hacia un salón del que no se es owner.
create policy memberships_insert_owner on public.memberships
  for insert to authenticated
  with check (app.has_role(salon_id, array['owner']::public.membership_role[]));

create policy memberships_update_owner on public.memberships
  for update to authenticated
  using (app.has_role(salon_id, array['owner']::public.membership_role[]))
  with check (app.has_role(salon_id, array['owner']::public.membership_role[]));

create policy memberships_delete_owner on public.memberships
  for delete to authenticated
  using (app.has_role(salon_id, array['owner']::public.membership_role[]));
