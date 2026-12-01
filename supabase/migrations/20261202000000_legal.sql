-- Textos legales (RF-61, ADR 0018), segunda parte en base de datos:
-- 1. Contrato de encargo del tratamiento (RGPD art. 28, RNF-52). Cada salón lo acepta al
--    crearse: se guarda qué versión, quién y cuándo (responsabilidad proactiva, art. 5.2).
-- 2. Conservación (RGPD art. 5.1.e, RNF-55): los clientes sin ninguna cita en 24 meses se
--    borran con todo su historial.
-- Requisitos: RF-61, RNF-10, RNF-11, RNF-52, RNF-55.

-- ---------------------------------------------------------------------------
-- Versión vigente del contrato
-- ---------------------------------------------------------------------------
-- La misma que PROCESSING_AGREEMENT_VERSION en packages/core (un test lo comprueba).
-- Si cambia el texto del contrato, se cambia aquí con una migración nueva.
create function app.processing_agreement_version()
returns text
language sql
immutable
set search_path = ''
as $$ select '2026-12-01'::text $$;

revoke all on function app.processing_agreement_version() from public;

-- ---------------------------------------------------------------------------
-- Aceptaciones del contrato
-- ---------------------------------------------------------------------------
-- on delete cascade del salón: si el salón se borra, ya no hay encargo que probar.
-- accepted_by se queda en null si se borra la cuenta: la aceptación sigue valiendo.
create table public.processing_agreements (
  salon_id uuid not null references public.salons (id) on delete cascade,
  version text not null
    constraint processing_agreements_version_format check (version ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  accepted_by uuid references auth.users (id) on delete set null,
  accepted_at timestamptz not null default now(),
  primary key (salon_id, version)
);

comment on table public.processing_agreements is
  'Versiones del contrato de encargo (RGPD art. 28) que ha aceptado cada salón, con quién y cuándo (RNF-52).';

create index processing_agreements_accepted_by_idx on public.processing_agreements (accepted_by);

-- RLS: solo el propietario del salón lo ve. Nadie escribe directamente: solo create_salon y
-- accept_processing_agreement, que fijan quién y cuándo. Nadie puede cambiar ni borrar una
-- aceptación.
alter table public.processing_agreements enable row level security;
revoke all on table public.processing_agreements from anon, authenticated;
grant select on table public.processing_agreements to authenticated;

create policy processing_agreements_select_owner on public.processing_agreements
  for select to authenticated
  using (app.has_role(salon_id, array['owner']::public.membership_role[]));

-- ---------------------------------------------------------------------------
-- create_salon: ahora exige aceptar la versión vigente del contrato
-- ---------------------------------------------------------------------------
-- Se borra la versión de 6 argumentos para que no quede ninguna puerta de alta sin contrato.
drop function public.create_salon(text, text, text, text, text, text);

create function public.create_salon(
  p_name text,
  p_slug text,
  p_time_zone text default 'Europe/Madrid',
  p_default_locale text default 'es',
  p_phone text default null,
  p_address text default null,
  p_agreement_version text default null
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_owned integer;
  v_salon uuid;
begin
  if v_user is null then
    raise exception 'auth required' using errcode = '42501';
  end if;

  if p_agreement_version is distinct from app.processing_agreement_version() then
    raise exception 'processing agreement required' using errcode = 'P0001', hint = 'agreement_required';
  end if;

  if not exists (
    select 1 from pg_catalog.pg_timezone_names tz where tz.name = p_time_zone
  ) then
    raise exception 'invalid time zone' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user::text, 0));

  select count(*) into v_owned
  from public.memberships m
  where m.user_id = v_user and m.role = 'owner';

  if v_owned > 0 and not app.owner_mfa_ok() then
    raise exception 'mfa required' using errcode = '42501', hint = 'mfa_required';
  end if;

  if v_owned >= app.max_owned_salons() then
    raise exception 'owned salon limit reached' using errcode = 'P0001', hint = 'salon_limit';
  end if;

  insert into public.salons (name, slug, time_zone, default_locale, phone, address)
  values (p_name, p_slug, p_time_zone, p_default_locale, p_phone, p_address)
  returning id into v_salon;

  insert into public.memberships (salon_id, user_id, role)
  values (v_salon, v_user, 'owner');

  insert into public.processing_agreements (salon_id, version, accepted_by)
  values (v_salon, p_agreement_version, v_user);

  return v_salon;
end;
$$;

comment on function public.create_salon(text, text, text, text, text, text, text) is
  'Alta de salón: crea el salón, deja a quien llama como owner y guarda la aceptación del contrato de encargo (RF-02, RF-04, RNF-52).';

revoke all on function public.create_salon(text, text, text, text, text, text, text) from public, anon;
grant execute on function public.create_salon(text, text, text, text, text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- accept_processing_agreement: para los salones creados antes del contrato, o cuando
-- haya una versión nueva
-- ---------------------------------------------------------------------------
create function public.accept_processing_agreement(p_salon_id uuid, p_version text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'auth required' using errcode = '42501';
  end if;
  if not app.has_role(p_salon_id, array['owner']::public.membership_role[]) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if not app.owner_mfa_ok() then
    raise exception 'mfa required' using errcode = '42501', hint = 'mfa_required';
  end if;
  if p_version is distinct from app.processing_agreement_version() then
    raise exception 'unknown agreement version' using errcode = 'P0001', hint = 'agreement_version';
  end if;

  -- Aceptar dos veces no cambia la primera aceptación.
  insert into public.processing_agreements (salon_id, version, accepted_by)
  values (p_salon_id, p_version, v_user)
  on conflict (salon_id, version) do nothing;
end;
$$;

comment on function public.accept_processing_agreement(uuid, text) is
  'El propietario acepta la versión vigente del contrato de encargo (RGPD art. 28, RNF-52).';

revoke all on function public.accept_processing_agreement(uuid, text) from public, anon;
grant execute on function public.accept_processing_agreement(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Conservación: borrar clientes sin actividad (RGPD art. 5.1.e, RNF-55)
-- ---------------------------------------------------------------------------
-- Borra los clientes que llevan p_months meses sin ninguna cita (ni pasada ni futura) y
-- que se crearon antes de ese plazo. El borrado arrastra sus citas (on delete cascade).
-- Lo ejecuta el rol postgres una vez al día (workflow demo-diaria en staging). Nadie con
-- anon o authenticated puede llamarla. Devuelve cuántos clientes ha borrado.
create function app.purge_inactive_clients(p_months integer default 24)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_limit timestamptz;
  v_deleted integer;
begin
  if p_months is null or p_months < 1 then
    raise exception 'invalid retention' using errcode = '22023';
  end if;
  v_limit := pg_catalog.now() - pg_catalog.make_interval(months => p_months);

  delete from public.clients c
  where c.created_at < v_limit
    and not exists (
      select 1 from public.appointments a
      where a.client_id = c.id and a.ends_at >= v_limit
    );
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

comment on function app.purge_inactive_clients(integer) is
  'Borra los clientes sin ninguna cita en los últimos p_months meses, con su historial (RGPD art. 5.1.e, RNF-55).';

revoke all on function app.purge_inactive_clients(integer) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Salones de la demo (ADR 0012 y 0017): se crean sin create_salon, así que la aceptación se
-- guarda al darles propietario. Solo para los salones demo fijos, nunca para uno real.
-- ---------------------------------------------------------------------------
create function app.demo_owner_accepts_agreement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role = 'owner' and new.salon_id = any (app.demo_fixed_salon_ids()) then
    insert into public.processing_agreements (salon_id, version, accepted_by)
    values (new.salon_id, app.processing_agreement_version(), new.user_id)
    on conflict (salon_id, version) do nothing;
  end if;
  return new;
end;
$$;

revoke all on function app.demo_owner_accepts_agreement() from public, anon, authenticated;

create trigger memberships_demo_agreement
  after insert on public.memberships
  for each row execute function app.demo_owner_accepts_agreement();
