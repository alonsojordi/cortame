-- Baja del salón con exportación previa, espera y justificante verificable (RF-65; ADR 0023).
-- - Solo el propietario (con el segundo factor si lo tiene) la pide, y solo si ha descargado sus
--   datos en los últimos 7 días (RF-62). La espera es de 1 a 30 días y se puede cancelar.
-- - Al vencer la espera, un servicio de confianza (la web con la clave secreta) borra los
--   archivos de Storage y llama a execute_salon_deletion(), que borra el salón y con él, por
--   cascada, todos sus datos. El borrado directo en Storage desde SQL no está permitido.
-- - El justificante (deletion_receipts) se crea al pedir la baja y se completa al ejecutarla.
--   NO contiene datos personales ni el nombre del salón: solo un identificador al azar, un
--   resumen irreversible del id del salón, fechas, cuántas fichas había y una huella.

-- ---------------------------------------------------------------------------
-- Justificantes
-- ---------------------------------------------------------------------------
create table public.deletion_receipts (
  id uuid primary key default gen_random_uuid(),
  -- SHA-256 del id del salón: permite al propietario comprobar que es el suyo sin guardar el id.
  salon_ref text not null,
  status text not null default 'pending'
    constraint deletion_receipts_status_check check (status in ('pending', 'cancelled', 'executed')),
  requested_at timestamptz not null default now(),
  scheduled_at timestamptz not null,
  cancelled_at timestamptz,
  executed_at timestamptz,
  clients_deleted integer,
  appointments_deleted integer,
  services_deleted integer,
  staff_deleted integer,
  -- SHA-256 de los datos del justificante: detecta una copia impresa alterada.
  fingerprint text,
  constraint deletion_receipts_executed_check check (
    status <> 'executed' or (
      executed_at is not null and fingerprint is not null
      and clients_deleted is not null and appointments_deleted is not null
      and services_deleted is not null and staff_deleted is not null
    )
  )
);

comment on table public.deletion_receipts is
  'Justificantes de baja de salón (RF-65). Sin datos personales; sobreviven al borrado del salón.';

-- Nadie lee ni escribe la tabla desde la API: se consulta con verify_deletion_receipt().
alter table public.deletion_receipts enable row level security;
revoke all on table public.deletion_receipts from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Bajas pendientes (una por salón)
-- ---------------------------------------------------------------------------
create table public.salon_deletions (
  salon_id uuid primary key references public.salons (id) on delete cascade,
  receipt_id uuid not null references public.deletion_receipts (id),
  requested_by uuid,
  wait_days integer not null
    constraint salon_deletions_wait_range check (wait_days between 1 and 30),
  requested_at timestamptz not null default now(),
  scheduled_at timestamptz not null
);

comment on table public.salon_deletions is
  'Bajas de salón pedidas y aún no ejecutadas (RF-65). Se borra al cancelar o al ejecutar.';

alter table public.salon_deletions enable row level security;
revoke all on table public.salon_deletions from anon, authenticated;
grant select on table public.salon_deletions to authenticated;

create policy salon_deletions_select_owner on public.salon_deletions
  for select to authenticated
  using (app.has_role(salon_id, array['owner']::public.membership_role[]) and app.owner_mfa_ok());

-- ---------------------------------------------------------------------------
-- Registro de actividad: dos acciones nuevas
-- ---------------------------------------------------------------------------
alter table public.audit_log drop constraint audit_log_action_check;
alter table public.audit_log add constraint audit_log_action_check check (
  action in (
    'export',
    'client_exported',
    'client_erased',
    'client_merged',
    'client_purged',
    'team_added',
    'team_removed',
    'team_role_changed',
    'staff_added',
    'staff_removed',
    'import',
    'import_undone',
    'deletion_requested',
    'deletion_cancelled'
  )
);

-- Texto sobre el que se calcula la huella: lo puede recomponer quien tenga el justificante.
create function app.deletion_fingerprint_text(
  p_id uuid, p_salon_ref text, p_requested timestamptz, p_executed timestamptz,
  p_clients integer, p_appointments integer, p_services integer, p_staff integer
)
returns text
language sql
immutable
set search_path = ''
as $$
  select pg_catalog.concat_ws('|',
    'cortame-baja-v1', p_id::text, p_salon_ref,
    pg_catalog.to_char(p_requested at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    pg_catalog.to_char(p_executed at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    p_clients::text, p_appointments::text, p_services::text, p_staff::text)
$$;

revoke all on function app.deletion_fingerprint_text(uuid, text, timestamptz, timestamptz, integer, integer, integer, integer) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Pedir la baja
-- ---------------------------------------------------------------------------
-- Devuelve {receipt_id, scheduled_at}. Errores: 42501 (no es el propietario o es una demo),
-- 22023 (espera fuera de 1 a 30 días), 55000 (sin exportación en los últimos 7 días) y 23505
-- (ya hay una baja pedida).
create function public.request_salon_deletion(p_salon_id uuid, p_wait_days integer)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_receipt uuid;
  v_scheduled timestamptz;
begin
  if not (
    app.has_role(p_salon_id, array['owner']::public.membership_role[]) and app.owner_mfa_ok()
  ) or app.is_demo_salon(p_salon_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_wait_days is null or p_wait_days not between 1 and 30 then
    raise exception 'wait out of range' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.audit_log l
    where l.salon_id = p_salon_id and l.action = 'export'
      and l.created_at > pg_catalog.now() - interval '7 days'
  ) then
    raise exception 'export required' using errcode = '55000';
  end if;
  if exists (select 1 from public.salon_deletions d where d.salon_id = p_salon_id) then
    raise exception 'already requested' using errcode = '23505';
  end if;

  v_scheduled := pg_catalog.now() + pg_catalog.make_interval(days => p_wait_days);
  insert into public.deletion_receipts (salon_ref, scheduled_at)
  values (
    pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p_salon_id::text, 'UTF8')), 'hex'),
    v_scheduled
  )
  returning id into v_receipt;
  insert into public.salon_deletions (salon_id, receipt_id, requested_by, wait_days, scheduled_at)
  values (p_salon_id, v_receipt, (select auth.uid()), p_wait_days, v_scheduled);
  perform app.audit(p_salon_id, 'deletion_requested');

  return pg_catalog.jsonb_build_object('receipt_id', v_receipt, 'scheduled_at', v_scheduled);
end;
$$;

revoke all on function public.request_salon_deletion(uuid, integer) from public, anon;
grant execute on function public.request_salon_deletion(uuid, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Cancelar la baja (en cualquier momento antes de ejecutarla)
-- ---------------------------------------------------------------------------
create function public.cancel_salon_deletion(p_salon_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_receipt uuid;
begin
  if not (
    app.has_role(p_salon_id, array['owner']::public.membership_role[]) and app.owner_mfa_ok()
  ) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  delete from public.salon_deletions d where d.salon_id = p_salon_id returning d.receipt_id into v_receipt;
  if v_receipt is null then
    raise exception 'no pending deletion' using errcode = 'P0002';
  end if;
  update public.deletion_receipts
  set status = 'cancelled', cancelled_at = pg_catalog.now()
  where id = v_receipt;
  perform app.audit(p_salon_id, 'deletion_cancelled');
end;
$$;

revoke all on function public.cancel_salon_deletion(uuid) from public, anon;
grant execute on function public.cancel_salon_deletion(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Ejecutar (solo la clave secreta del servidor)
-- ---------------------------------------------------------------------------
-- Salones cuya espera ha vencido.
create function public.due_salon_deletions()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select d.salon_id from public.salon_deletions d where d.scheduled_at <= pg_catalog.now()
$$;

revoke all on function public.due_salon_deletions() from public, anon, authenticated;
grant execute on function public.due_salon_deletions() to service_role;

-- Borra el salón (y, por cascada, todo lo suyo) y completa el justificante. Devuelve el id del
-- justificante. La web llama a esta función después de borrar los archivos de Storage.
create function public.execute_salon_deletion(p_salon_id uuid)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_deletion public.salon_deletions;
  v_receipt public.deletion_receipts;
  v_clients integer;
  v_appointments integer;
  v_services integer;
  v_staff integer;
  v_executed timestamptz := pg_catalog.now();
  v_fingerprint text;
begin
  select * into v_deletion from public.salon_deletions d
  where d.salon_id = p_salon_id and d.scheduled_at <= pg_catalog.now()
  for update;
  if not found or app.is_demo_salon(p_salon_id) then
    raise exception 'no due deletion' using errcode = 'P0002';
  end if;
  select * into v_receipt from public.deletion_receipts r where r.id = v_deletion.receipt_id;

  select pg_catalog.count(*) into v_clients from public.clients c where c.salon_id = p_salon_id;
  select pg_catalog.count(*) into v_appointments from public.appointments a where a.salon_id = p_salon_id;
  select pg_catalog.count(*) into v_services from public.services s where s.salon_id = p_salon_id;
  select pg_catalog.count(*) into v_staff from public.staff t where t.salon_id = p_salon_id;

  v_fingerprint := pg_catalog.encode(
    pg_catalog.sha256(pg_catalog.convert_to(
      app.deletion_fingerprint_text(
        v_receipt.id, v_receipt.salon_ref, v_receipt.requested_at, v_executed,
        v_clients, v_appointments, v_services, v_staff
      ), 'UTF8')),
    'hex'
  );

  update public.deletion_receipts
  set status = 'executed', executed_at = v_executed,
      clients_deleted = v_clients, appointments_deleted = v_appointments,
      services_deleted = v_services, staff_deleted = v_staff,
      fingerprint = v_fingerprint
  where id = v_receipt.id;

  -- El resto desaparece por cascada: citas, clientes, notas, servicios, equipo, horarios,
  -- invitaciones, visitas, lotes de importación, registro de actividad y esta baja.
  delete from public.salons s where s.id = p_salon_id;
  return v_receipt.id;
end;
$$;

revoke all on function public.execute_salon_deletion(uuid) from public, anon, authenticated;
grant execute on function public.execute_salon_deletion(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- Verificar un justificante (pública: el identificador es un uuid al azar)
-- ---------------------------------------------------------------------------
create function public.verify_deletion_receipt(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
    'id', r.id,
    'status', r.status,
    -- La referencia solo se publica cuando el salón ya no existe: así no vincula un salón vivo.
    'salon_ref', case when r.status = 'executed' then r.salon_ref end,
    'requested_at', r.requested_at,
    'scheduled_at', r.scheduled_at,
    'cancelled_at', r.cancelled_at,
    'executed_at', r.executed_at,
    'clients_deleted', r.clients_deleted,
    'appointments_deleted', r.appointments_deleted,
    'services_deleted', r.services_deleted,
    'staff_deleted', r.staff_deleted,
    'fingerprint', r.fingerprint
  )
  from public.deletion_receipts r
  where r.id = p_id
$$;

revoke all on function public.verify_deletion_receipt(uuid) from public;
grant execute on function public.verify_deletion_receipt(uuid) to anon, authenticated;
