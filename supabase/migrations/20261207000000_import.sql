-- Importación de clientes y citas futuras desde un CSV, con lote y deshacer (RF-63; ADR 0023).
-- - Solo el propietario (con el segundo factor si lo tiene): son datos personales en bloque.
-- - La web valida y normaliza con packages/core; aquí se vuelve a comprobar lo que importa:
--   permisos, tamaño del lote, que el servicio lo haga el profesional y el anti-solape.
-- - Todo el lote va en una transacción. Una cita que choca con otra NO se fuerza: se devuelve
--   en la lista de conflictos y el resto se importa.
-- - Cada lote tiene un identificador y se puede deshacer: se borran las citas futuras del lote
--   y los clientes que creó y siguen sin citas ni notas.

-- ---------------------------------------------------------------------------
-- Lotes
-- ---------------------------------------------------------------------------
create table public.import_batches (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references public.salons (id) on delete cascade,
  kind text not null
    constraint import_batches_kind_check check (kind in ('clients', 'appointments')),
  created_by uuid,
  created_at timestamptz not null default now(),
  clients_created integer not null default 0,
  appointments_created integer not null default 0,
  undone_at timestamptz
);

comment on table public.import_batches is
  'Lotes de importación del salón (RF-63): permiten deshacer una importación. Sin datos personales.';

create index import_batches_salon_idx on public.import_batches (salon_id, created_at desc);

alter table public.import_batches enable row level security;
revoke all on table public.import_batches from anon, authenticated;
grant select on table public.import_batches to authenticated;

create policy import_batches_select_owner on public.import_batches
  for select to authenticated
  using (app.has_role(salon_id, array['owner']::public.membership_role[]) and app.owner_mfa_ok());

alter table public.clients
  add column import_batch_id uuid references public.import_batches (id) on delete set null;
alter table public.appointments
  add column import_batch_id uuid references public.import_batches (id) on delete set null;

create index clients_import_batch_idx on public.clients (import_batch_id)
  where import_batch_id is not null;
create index appointments_import_batch_idx on public.appointments (import_batch_id)
  where import_batch_id is not null;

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
    'import_undone'
  )
);

-- Deshacer una importación borra clientes: no debe apuntarse como «ficha unida».
create or replace function app.audit_clients()
returns trigger
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if old.anonymized_at is null and new.anonymized_at is not null then
      perform app.audit(new.salon_id, 'client_erased');
    end if;
    return new;
  end if;
  if coalesce(pg_catalog.current_setting('app.skip_client_audit', true), 'off') = 'on' then
    return old;
  end if;
  perform app.audit(
    old.salon_id,
    case when (select auth.uid()) is null then 'client_purged' else 'client_merged' end
  );
  return old;
end;
$$;

-- ---------------------------------------------------------------------------
-- Importar
-- ---------------------------------------------------------------------------
-- p_rows es una lista (máximo 2000) de objetos:
--   clientes: {row, name, phone, email}
--   citas:    {row, name, phone, email, starts_at, service_id, staff_id}
-- `row` es el número de fila del archivo, para poder decir cuál chocó.
-- Devuelve {batch_id, clients_created, appointments_created, conflicts: [{row, code}]} con
-- code = overlap | past | service | invalid.
create function public.import_data(p_salon_id uuid, p_kind text, p_rows jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_batch uuid;
  v_locale text;
  v_elem jsonb;
  v_row integer;
  v_name text;
  v_phone text;
  v_email text;
  v_client uuid;
  v_client_new boolean;
  v_clients integer := 0;
  v_appointments integer := 0;
  v_conflicts jsonb := '[]'::jsonb;
  v_service uuid;
  v_staff uuid;
  v_start timestamptz;
  v_ends timestamptz;
  v_minutes integer;
  v_service_name text;
  v_appointment uuid;
  v_valid boolean;
begin
  if not (
    app.has_role(p_salon_id, array['owner']::public.membership_role[]) and app.owner_mfa_ok()
  ) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_kind not in ('clients', 'appointments') then
    raise exception 'kind not allowed' using errcode = '22023';
  end if;
  if p_rows is null or pg_catalog.jsonb_typeof(p_rows) <> 'array'
     or pg_catalog.jsonb_array_length(p_rows) not between 1 and 2000 then
    raise exception 'rows out of range' using errcode = '22023';
  end if;

  select s.default_locale into v_locale from public.salons s where s.id = p_salon_id;

  insert into public.import_batches (salon_id, kind, created_by)
  values (p_salon_id, p_kind, (select auth.uid()))
  returning id into v_batch;

  for v_elem in select e.value from pg_catalog.jsonb_array_elements(p_rows) as e loop
    -- La web ya validó cada fila, pero esta función se puede llamar directamente: una fila mal
    -- formada se lista como «invalid» en vez de abortar el lote (y de dejar el dato en el log).
    v_valid := true;
    begin
      v_row := (v_elem ->> 'row')::integer;
      v_name := pg_catalog.btrim(v_elem ->> 'name');
      v_phone := v_elem ->> 'phone';
      v_email := nullif(pg_catalog.lower(pg_catalog.btrim(v_elem ->> 'email')), '');
      if p_kind = 'appointments' then
        v_service := (v_elem ->> 'service_id')::uuid;
        v_staff := (v_elem ->> 'staff_id')::uuid;
        v_start := (v_elem ->> 'starts_at')::timestamptz;
      end if;
    exception
      when invalid_text_representation or invalid_datetime_format
        or datetime_field_overflow or numeric_value_out_of_range then
        v_valid := false;
    end;
    if v_valid and (
      v_row is null
      or v_name is null or pg_catalog.char_length(v_name) not between 1 and 80
      or v_phone is null or v_phone !~ '^\+[1-9][0-9]{6,14}$' or v_phone like '+999%'
      or (v_email is not null and (
        pg_catalog.char_length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
      ))
      or (p_kind = 'appointments' and (v_service is null or v_staff is null or v_start is null))
    ) then
      v_valid := false;
    end if;
    if not v_valid then
      v_conflicts := v_conflicts || pg_catalog.jsonb_build_object(
        'row', coalesce(v_row, 0), 'code', 'invalid'
      );
      v_row := null;
      continue;
    end if;

    if p_kind = 'clients' then
      insert into public.clients (salon_id, name, phone, email, locale, import_batch_id)
      values (p_salon_id, v_name, v_phone, v_email, v_locale, v_batch)
      on conflict on constraint clients_phone_per_salon_key do nothing;
      if found then
        v_clients := v_clients + 1;
      end if;
      continue;
    end if;

    if v_start <= pg_catalog.now() then
      v_conflicts := v_conflicts || pg_catalog.jsonb_build_object('row', v_row, 'code', 'past');
      continue;
    end if;
    v_minutes := app.service_minutes(p_salon_id, v_service, v_staff, false);
    if v_minutes is null then
      v_conflicts := v_conflicts || pg_catalog.jsonb_build_object('row', v_row, 'code', 'service');
      continue;
    end if;
    v_ends := v_start + pg_catalog.make_interval(mins => v_minutes);
    select s.name into v_service_name from public.services s where s.id = v_service;

    -- Un bloque propio: si la cita choca, se deshace también el cliente que se creó para ella.
    begin
      v_client_new := false;
      insert into public.clients (salon_id, name, phone, email, locale, import_batch_id)
      values (p_salon_id, v_name, v_phone, v_email, v_locale, v_batch)
      on conflict on constraint clients_phone_per_salon_key do nothing
      returning id into v_client;
      if v_client is null then
        select c.id into v_client from public.clients c
        where c.salon_id = p_salon_id and c.phone = v_phone;
      else
        v_client_new := true;
      end if;

      insert into public.appointments (
        salon_id, client_id, status, source, starts_at, ends_at, locale,
        contact_name, contact_email, import_batch_id
      )
      values (p_salon_id, v_client, 'confirmed', 'manual', v_start, v_ends, v_locale,
              v_name, v_email, v_batch)
      returning id into v_appointment;

      insert into public.appointment_items (
        appointment_id, salon_id, position, service_id, staff_id, service_name, duration_minutes
      )
      values (v_appointment, p_salon_id, 1, v_service, v_staff, v_service_name, v_minutes);

      insert into public.appointment_segments (appointment_id, salon_id, staff_id, during, kind)
      values (v_appointment, p_salon_id, v_staff, pg_catalog.tstzrange(v_start, v_ends, '[)'), 'active');
    exception
      when exclusion_violation then
        v_conflicts := v_conflicts || pg_catalog.jsonb_build_object('row', v_row, 'code', 'overlap');
        continue;
    end;
    v_appointments := v_appointments + 1;
    if v_client_new then
      v_clients := v_clients + 1;
    end if;
  end loop;

  update public.import_batches
  set clients_created = v_clients, appointments_created = v_appointments
  where id = v_batch;

  perform app.audit(p_salon_id, 'import');

  return pg_catalog.jsonb_build_object(
    'batch_id', v_batch,
    'clients_created', v_clients,
    'appointments_created', v_appointments,
    'conflicts', v_conflicts
  );
end;
$$;

revoke all on function public.import_data(uuid, text, jsonb) from public, anon;
grant execute on function public.import_data(uuid, text, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Deshacer
-- ---------------------------------------------------------------------------
-- Borra las citas del lote que siguen pendientes o confirmadas y en el futuro, y los clientes
-- que creó el lote y siguen sin citas ni notas. Lo que ya se usó (una cita atendida, un
-- cliente con historial o notas) se queda. Devuelve {appointments_removed, clients_removed}.
create function public.undo_import(p_salon_id uuid, p_batch_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_appointments integer;
  v_clients integer;
begin
  if not (
    app.has_role(p_salon_id, array['owner']::public.membership_role[]) and app.owner_mfa_ok()
  ) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  perform 1 from public.import_batches b
  where b.id = p_batch_id and b.salon_id = p_salon_id and b.undone_at is null
  for update;
  if not found then
    raise exception 'batch not found' using errcode = 'P0002';
  end if;

  delete from public.appointments a
  where a.salon_id = p_salon_id and a.import_batch_id = p_batch_id
    and a.status in ('pending', 'confirmed') and a.starts_at > pg_catalog.now();
  get diagnostics v_appointments = row_count;

  -- Se bloquean primero las fichas candidatas: una reserva que llegue ahora mismo para una de
  -- ellas espera, y el borrado de abajo (otra consulta, con foto nueva) la ve y no la arrastra.
  perform 1 from public.clients c
  where c.salon_id = p_salon_id and c.import_batch_id = p_batch_id
  for update;
  perform pg_catalog.set_config('app.skip_client_audit', 'on', true);
  delete from public.clients c
  where c.salon_id = p_salon_id and c.import_batch_id = p_batch_id
    and c.notes is null
    and not exists (select 1 from public.appointments a where a.client_id = c.id and a.salon_id = c.salon_id)
    and not exists (select 1 from public.client_notes n where n.client_id = c.id and n.salon_id = c.salon_id);
  get diagnostics v_clients = row_count;
  perform pg_catalog.set_config('app.skip_client_audit', 'off', true);

  update public.import_batches set undone_at = pg_catalog.now() where id = p_batch_id;
  perform app.audit(p_salon_id, 'import_undone');

  return pg_catalog.jsonb_build_object(
    'appointments_removed', v_appointments,
    'clients_removed', v_clients
  );
end;
$$;

revoke all on function public.undo_import(uuid, uuid) from public, anon;
grant execute on function public.undo_import(uuid, uuid) to authenticated;
