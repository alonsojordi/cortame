-- Modo prueba por entorno y MFA obligatoria desde la primera cita (ADR 0010, cambia el
-- ADR 0007). Requisitos: RNF-01, RNF-35. RGPD art. 5.1.c y 25.
--
-- - app.environment: una sola fila con el modo de ESTE proyecto de Supabase. La migración
--   la deja apagada (fallo seguro). Solo la cambia el workflow del entorno con la
--   contraseña de la base de datos (rol postgres). Está en el esquema app, que la API no
--   publica, y no tiene permisos para anon ni authenticated.
-- - app.owner_mfa_ok(): la MFA se puede aplazar si el modo prueba está encendido o si
--   ninguno de los salones de la persona tiene todavía una cita. Una vez activada, se
--   exige siempre (aal2), como hasta ahora.

-- ---------------------------------------------------------------------------
-- Configuración del entorno: una fila
-- ---------------------------------------------------------------------------
create table app.environment (
  id boolean primary key default true,
  test_mode boolean not null default false,
  updated_at timestamptz not null default now(),
  constraint environment_single_row check (id)
);

comment on table app.environment is
  'Una fila con el modo de este entorno. Apagado por defecto; solo lo cambia el workflow del entorno (ADR 0010).';

insert into app.environment (id, test_mode) values (true, false);

alter table app.environment enable row level security;
-- Sin políticas: nadie con anon o authenticated la lee ni la escribe.
revoke all on table app.environment from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Lectura del modo
-- ---------------------------------------------------------------------------
create function app.test_mode()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select e.test_mode from app.environment e where e.id), false);
$$;

revoke all on function app.test_mode() from public;
grant execute on function app.test_mode() to authenticated;

comment on function app.test_mode() is
  'true si este entorno está en modo prueba (ADR 0010). Si falta la fila, false.';

-- ---------------------------------------------------------------------------
-- ¿Algún salón de la persona tiene ya una cita? Cuenta cualquier cita, también las
-- apuntadas por el salón o canceladas: todas guardan datos de un cliente.
-- ---------------------------------------------------------------------------
create function app.owner_has_appointments()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    join public.appointments a on a.salon_id = m.salon_id
    where m.user_id = (select auth.uid())
      and m.role = 'owner'
  );
$$;

revoke all on function app.owner_has_appointments() from public;
grant execute on function app.owner_has_appointments() to authenticated;

comment on function app.owner_has_appointments() is
  'true si algún salón del que la persona es owner tiene al menos una cita (ADR 0010).';

-- ---------------------------------------------------------------------------
-- Regla de la MFA de propietarios. create or replace conserva el OID: las políticas que
-- ya la usan aplican la regla nueva sin cambiar.
-- ---------------------------------------------------------------------------
create or replace function app.owner_mfa_ok()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select auth.jwt() ->> 'aal'), '') = 'aal2'
    or (
      not exists (
        select 1
        from auth.mfa_factors f
        where f.user_id = (select auth.uid())
          and f.status = 'verified'
      )
      and (app.test_mode() or not app.owner_has_appointments())
    );
$$;

comment on function app.owner_mfa_ok() is
  'true si la sesión ha pasado el segundo factor (aal2), o si la persona no ha activado ninguno y la MFA aún se puede aplazar: modo prueba o ningún salón con citas (RNF-01, ADR 0010).';

-- ---------------------------------------------------------------------------
-- Para la web: el mismo dato que usa la base de datos, sin dejar cambiarlo.
-- ---------------------------------------------------------------------------
create function public.is_test_mode()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app.test_mode();
$$;

revoke all on function public.is_test_mode() from public, anon;
grant execute on function public.is_test_mode() to authenticated;

comment on function public.is_test_mode() is
  'Modo prueba de la base de datos, solo para consultarlo (ADR 0010).';

create function public.owner_has_appointments()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app.owner_has_appointments();
$$;

revoke all on function public.owner_has_appointments() from public, anon;
grant execute on function public.owner_has_appointments() to authenticated;

comment on function public.owner_has_appointments() is
  'true si algún salón de la persona tiene ya una cita: desde entonces, fuera del modo prueba, la MFA es obligatoria (ADR 0010).';
