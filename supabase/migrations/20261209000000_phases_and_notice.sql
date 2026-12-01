-- Iteración 1 (prompt 10): fases reales y ventana de reserva.
-- Requisitos: RF-11, RF-13, RF-14, RF-22, RF-35, RF-36, RF-37.
--
-- Hasta ahora una cita guardaba un único tramo `active` por toda su duración, así que el
-- profesional quedaba ocupado también durante la exposición. A partir de ahora cada fase
-- es un tramo: las `active` entran en la restricción de exclusión (no se pueden solapar) y
-- las `processing` no. Por eso dos clientes pueden coincidir con el mismo profesional si
-- uno está en exposición, y la restricción de Postgres sigue impidiendo dos fases activas
-- a la vez. Ver ADR 0024.

-- ---------------------------------------------------------------------------
-- Antelación mínima y máxima de reserva por salón (RF-36)
-- ---------------------------------------------------------------------------
alter table public.salons
  add column booking_min_notice_minutes integer not null default 60
    constraint salons_min_notice_range check (booking_min_notice_minutes between 0 and 10080),
  add column booking_max_days_ahead integer not null default 60
    constraint salons_max_days_range check (booking_max_days_ahead between 1 and 365);

comment on column public.salons.booking_min_notice_minutes is
  'Antelación mínima para reservar online y para cambiar o cancelar desde el enlace (RF-35, RF-36).';
comment on column public.salons.booking_max_days_ahead is
  'Hasta cuántos días por delante se puede reservar online (RF-36).';

-- ---------------------------------------------------------------------------
-- Tramos de un servicio con un profesional
-- ---------------------------------------------------------------------------
-- Una fila por fase, en orden. Es la misma regla que `serviceBlocks` en packages/core:
-- - el ajuste del profesional (RF-11) se suma a su fase activa más larga (la primera si
--   empatan), sin dejarla por debajo de 5 minutos;
-- - el margen de limpieza (RF-13) se suma al final de la última fase, que es activa.
-- No devuelve nada si el profesional no hace el servicio, está inactivo o el servicio no
-- se puede reservar (con p_require_online, tampoco si no es reservable online).
create function app.service_blocks(
  p_salon_id uuid,
  p_service_id uuid,
  p_staff_id uuid,
  p_require_online boolean
)
returns table (kind public.service_phase_kind, offset_minutes integer, minutes integer)
language sql
stable
security definer
set search_path = ''
as $$
  with chosen as (
    select s.id as service_id, s.buffer_minutes, ss.extra_minutes
    from public.services s
    join public.staff_services ss on ss.service_id = s.id and ss.salon_id = s.salon_id
    join public.staff st on st.id = ss.staff_id and st.active
    where s.id = p_service_id and s.salon_id = p_salon_id
      and s.active and (s.online_bookable or not p_require_online)
      and ss.staff_id = p_staff_id
      -- La primera y la última fase son activas (lo garantiza save_service, pero la tabla se
      -- puede escribir directamente): sin eso no habría tramos que entren en el anti-solape.
      and (select p.kind from public.service_phases p
           where p.service_id = s.id order by p.position limit 1) = 'active'
      and (select p.kind from public.service_phases p
           where p.service_id = s.id order by p.position desc limit 1) = 'active'
  ),
  marks as (
    select
      c.*,
      (select p.position from public.service_phases p
        where p.service_id = c.service_id and p.kind = 'active'
        order by p.duration_minutes desc, p.position limit 1) as longest,
      (select pg_catalog.max(p.position) from public.service_phases p
        where p.service_id = c.service_id) as last_position
    from chosen c
  ),
  sized as (
    select
      p.position,
      p.kind,
      (case when p.position = m.longest
            then greatest(5, p.duration_minutes + m.extra_minutes)
            else p.duration_minutes end
       + case when p.position = m.last_position and p.kind = 'active'
              then m.buffer_minutes else 0 end) as minutes
    from marks m
    join public.service_phases p on p.service_id = m.service_id
  )
  select
    z.kind,
    (pg_catalog.sum(z.minutes) over (order by z.position) - z.minutes)::integer,
    z.minutes::integer
  from sized z
  order by z.position
$$;

revoke all on function app.service_blocks(uuid, uuid, uuid, boolean) from public;

-- Minutos de principio a fin (para ver si cabe en el horario y para ends_at).
create or replace function app.service_minutes(
  p_salon_id uuid,
  p_service_id uuid,
  p_staff_id uuid,
  p_require_online boolean
)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select pg_catalog.max(b.offset_minutes + b.minutes)::integer
  from app.service_blocks(p_salon_id, p_service_id, p_staff_id, p_require_online) b
$$;

-- Guarda un tramo por fase. Si un tramo activo choca con otro del profesional, Postgres
-- lanza exclusion_violation (RF-22, RF-37): quien llama la captura como antes.
create function app.insert_segments(
  p_appointment_id uuid,
  p_salon_id uuid,
  p_staff_id uuid,
  p_service_id uuid,
  p_starts_at timestamptz,
  p_require_online boolean
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_rows integer;
begin
  insert into public.appointment_segments (appointment_id, salon_id, staff_id, during, kind)
  select
    p_appointment_id, p_salon_id, p_staff_id,
    pg_catalog.tstzrange(
      p_starts_at + pg_catalog.make_interval(mins => b.offset_minutes),
      p_starts_at + pg_catalog.make_interval(mins => b.offset_minutes + b.minutes),
      '[)'
    ),
    b.kind
  from app.service_blocks(p_salon_id, p_service_id, p_staff_id, p_require_online) b;
  get diagnostics v_rows = row_count;
  -- Una cita sin tramos activos se saltaría el anti-solape: nunca se guarda así.
  if v_rows = 0 then
    raise exception 'service not available for this staff' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function app.insert_segments(uuid, uuid, uuid, uuid, timestamptz, boolean) from public;

-- ---------------------------------------------------------------------------
-- Las funciones que crean o mueven citas guardan un tramo por fase
-- ---------------------------------------------------------------------------
create or replace function public.book_appointment(
  p_salon_id uuid,
  p_service_id uuid,
  p_staff_ids uuid[],
  p_starts_at timestamptz,
  p_client_name text,
  p_client_phone text,
  p_client_email text,
  p_locale text default 'es',
  p_manage_token_hash text default null
)
returns table (appointment_id uuid, staff_id uuid, starts_at timestamptz, ends_at timestamptz)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_service public.services%rowtype;
  v_client uuid;
  v_staff uuid;
  v_minutes integer;
  v_ends timestamptz;
  v_appointment uuid;
  v_name text := pg_catalog.btrim(p_client_name);
  v_email text := nullif(pg_catalog.lower(pg_catalog.btrim(p_client_email)), '');
  v_notice integer;
begin
  if p_staff_ids is null or pg_catalog.cardinality(p_staff_ids) not between 1 and 30 then
    raise exception 'between 1 and 30 staff' using errcode = '22023';
  end if;
  if p_starts_at is null or p_starts_at <= pg_catalog.now() then
    raise exception 'start must be in the future' using errcode = '22023';
  end if;

  -- Antelación mínima del salón (RF-36). Aquí se repite la comprobación del motor de huecos.
  -- El máximo de días solo lo aplica el motor: la función solo la ejecuta el servidor, que
  -- vuelve a calcular el hueco justo antes de reservar.
  select s.booking_min_notice_minutes
  into v_notice
  from public.salons s where s.id = p_salon_id;
  if not found then
    raise exception 'service not bookable' using errcode = 'P0002';
  end if;
  if p_starts_at < pg_catalog.now() + pg_catalog.make_interval(mins => v_notice) then
    raise exception 'too soon' using errcode = '22023';
  end if;

  select s.* into v_service
  from public.services s
  where s.id = p_service_id and s.salon_id = p_salon_id and s.active and s.online_bookable
    and exists (select 1 from public.service_phases p where p.service_id = s.id);
  if not found then
    raise exception 'service not bookable' using errcode = 'P0002';
  end if;

  -- El móvil identifica la ficha dentro del salón (RF-24). Si ya existe, no se toca: desde
  -- una página pública nadie reescribe los datos de otra persona. Los datos de contacto de
  -- esta reserva van en la cita (ADR 0019).
  insert into public.clients (salon_id, name, phone, email, locale)
  values (p_salon_id, v_name, p_client_phone, v_email, p_locale)
  on conflict on constraint clients_phone_per_salon_key do nothing
  returning id into v_client;
  if v_client is null then
    select c.id into v_client from public.clients c
    where c.salon_id = p_salon_id and c.phone = p_client_phone;
  end if;

  foreach v_staff in array p_staff_ids loop
    v_minutes := app.occupied_minutes(p_salon_id, v_service.id, v_staff);
    continue when v_minutes is null;
    v_ends := p_starts_at + pg_catalog.make_interval(mins => v_minutes);

    begin
      insert into public.appointments (
        salon_id, client_id, status, source, starts_at, ends_at, privacy_accepted_at,
        manage_token_hash, locale, contact_name, contact_email
      )
      values (
        p_salon_id, v_client, 'confirmed', 'online', p_starts_at, v_ends, pg_catalog.now(),
        p_manage_token_hash, p_locale, v_name, v_email
      )
      returning id into v_appointment;

      insert into public.appointment_items (appointment_id, salon_id, position, service_id, staff_id, service_name, duration_minutes)
      values (v_appointment, p_salon_id, 1, v_service.id, v_staff, v_service.name, v_minutes);

      perform app.insert_segments(v_appointment, p_salon_id, v_staff, v_service.id, p_starts_at, true);

      appointment_id := v_appointment;
      staff_id := v_staff;
      starts_at := p_starts_at;
      ends_at := v_ends;
      return next;
      return;
    exception
      -- Otro cliente acaba de coger el hueco con este profesional: se prueba el siguiente.
      -- El bloque deshace solo lo insertado en este intento.
      when exclusion_violation then
        null;
    end;
  end loop;

  raise exception 'slot taken' using errcode = '23P01';
end;
$$;

create or replace function public.reschedule_appointment_by_token(
  p_token_hash text,
  p_staff_ids uuid[],
  p_starts_at timestamptz,
  p_min_notice_minutes integer
)
returns table (appointment_id uuid, staff_id uuid, starts_at timestamptz, ends_at timestamptz)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_appointment public.appointments%rowtype;
  v_service_id uuid;
  v_staff uuid;
  v_minutes integer;
  v_ends timestamptz;
  v_notice integer;
begin
  if p_staff_ids is null or pg_catalog.cardinality(p_staff_ids) not between 1 and 30 then
    raise exception 'between 1 and 30 staff' using errcode = '22023';
  end if;
  if p_min_notice_minutes is null or p_min_notice_minutes not between 0 and 10080 then
    raise exception 'invalid notice' using errcode = '22023';
  end if;
  if p_starts_at is null or p_starts_at <= pg_catalog.now() then
    raise exception 'start must be in the future' using errcode = '22023';
  end if;

  select a.* into v_appointment
  from public.appointments a
  where a.manage_token_hash = p_token_hash
  for update;
  if not found then
    raise exception 'appointment not found' using errcode = 'P0002';
  end if;
  if v_appointment.status not in ('confirmed', 'pending') then
    raise exception 'appointment not active' using errcode = '55000';
  end if;
  if v_appointment.starts_at - pg_catalog.make_interval(mins => p_min_notice_minutes) < pg_catalog.now() then
    raise exception 'too late' using errcode = '22023';
  end if;

  -- La hora nueva respeta la antelación mínima del salón (RF-35, RF-36).
  select s.booking_min_notice_minutes
  into v_notice
  from public.salons s where s.id = v_appointment.salon_id;
  if p_starts_at < pg_catalog.now() + pg_catalog.make_interval(mins => v_notice) then
    raise exception 'too soon' using errcode = '22023';
  end if;

  select i.service_id into v_service_id
  from public.appointment_items i
  where i.appointment_id = v_appointment.id
  order by i.position
  limit 1;
  if v_service_id is null then
    raise exception 'service not bookable' using errcode = 'P0002';
  end if;

  foreach v_staff in array p_staff_ids loop
    v_minutes := app.occupied_minutes(v_appointment.salon_id, v_service_id, v_staff);
    continue when v_minutes is null;
    v_ends := p_starts_at + pg_catalog.make_interval(mins => v_minutes);

    begin
      -- Los tramos viejos se quitan antes, para poder moverla a una hora que se cruza
      -- con la suya. Si el intento falla, el bloque los devuelve.
      delete from public.appointment_segments where appointment_id = v_appointment.id;

      perform app.insert_segments(v_appointment.id, v_appointment.salon_id, v_staff, v_service_id, p_starts_at, true);

      update public.appointment_items
      set staff_id = v_staff, duration_minutes = v_minutes
      where appointment_id = v_appointment.id and position = 1;

      update public.appointments
      set starts_at = p_starts_at, ends_at = v_ends, sequence = sequence + 1
      where id = v_appointment.id;

      appointment_id := v_appointment.id;
      staff_id := v_staff;
      starts_at := p_starts_at;
      ends_at := v_ends;
      return next;
      return;
    exception
      when exclusion_violation then
        null;
    end;
  end loop;

  raise exception 'slot taken' using errcode = '23P01';
end;
$$;

create or replace function public.create_manual_appointment(
  p_salon_id uuid,
  p_service_id uuid,
  p_staff_id uuid,
  p_starts_at timestamptz,
  p_client_name text,
  p_client_phone text,
  p_client_email text default null,
  p_walk_in boolean default false
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_minutes integer;
  v_ends timestamptz;
  v_client uuid;
  v_locale text;
  v_service_name text;
  v_appointment uuid;
  v_name text := pg_catalog.btrim(p_client_name);
  v_email text := nullif(pg_catalog.lower(pg_catalog.btrim(p_client_email)), '');
begin
  if not app.can_manage_agenda(p_salon_id, p_staff_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  -- Se puede apuntar a alguien que acaba de llegar, pero no rellenar el pasado.
  if p_starts_at is null or p_starts_at < pg_catalog.now() - interval '1 hour' then
    raise exception 'start in the past' using errcode = '22023';
  end if;

  v_minutes := app.service_minutes(p_salon_id, p_service_id, p_staff_id, false);
  if v_minutes is null then
    raise exception 'service not available for this staff' using errcode = 'P0002';
  end if;
  v_ends := p_starts_at + pg_catalog.make_interval(mins => v_minutes);

  select s.default_locale into v_locale from public.salons s where s.id = p_salon_id;
  select s.name into v_service_name from public.services s where s.id = p_service_id;

  insert into public.clients (salon_id, name, phone, email, locale)
  values (p_salon_id, v_name, p_client_phone, v_email, v_locale)
  on conflict on constraint clients_phone_per_salon_key do nothing
  returning id into v_client;
  if v_client is null then
    select c.id into v_client from public.clients c
    where c.salon_id = p_salon_id and c.phone = p_client_phone;
  end if;

  insert into public.appointments (
    salon_id, client_id, status, source, starts_at, ends_at, locale, contact_name, contact_email
  )
  values (p_salon_id, v_client, 'confirmed',
          case when p_walk_in then 'walk_in' else 'manual' end::public.appointment_source,
          p_starts_at, v_ends, v_locale, v_name, v_email)
  returning id into v_appointment;

  insert into public.appointment_items (appointment_id, salon_id, position, service_id, staff_id, service_name, duration_minutes)
  values (v_appointment, p_salon_id, 1, p_service_id, p_staff_id, v_service_name, v_minutes);

  begin
    perform app.insert_segments(v_appointment, p_salon_id, p_staff_id, p_service_id, p_starts_at, false);
  exception
    when exclusion_violation then
      raise exception 'slot taken' using errcode = '23P01';
  end;

  return v_appointment;
end;
$$;

create or replace function public.move_appointment(
  p_appointment_id uuid,
  p_staff_id uuid,
  p_starts_at timestamptz
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_appointment public.appointments%rowtype;
  v_item public.appointment_items%rowtype;
  v_minutes integer;
  v_ends timestamptz;
begin
  select a.* into v_appointment from public.appointments a where a.id = p_appointment_id for update;
  if not found then
    raise exception 'appointment not found' using errcode = 'P0002';
  end if;
  select i.* into v_item from public.appointment_items i
  where i.appointment_id = v_appointment.id order by i.position limit 1;

  -- Hace falta permiso sobre el profesional de antes y sobre el de ahora.
  if not app.can_manage_agenda(v_appointment.salon_id, v_item.staff_id)
     or not app.can_manage_agenda(v_appointment.salon_id, p_staff_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if v_appointment.status not in ('confirmed', 'pending') then
    raise exception 'appointment not active' using errcode = '55000';
  end if;
  if p_starts_at is null or p_starts_at < pg_catalog.now() - interval '1 hour' then
    raise exception 'start in the past' using errcode = '22023';
  end if;

  v_minutes := app.service_minutes(v_appointment.salon_id, v_item.service_id, p_staff_id, false);
  if v_minutes is null then
    raise exception 'service not available for this staff' using errcode = 'P0002';
  end if;
  v_ends := p_starts_at + pg_catalog.make_interval(mins => v_minutes);

  begin
    delete from public.appointment_segments where appointment_id = v_appointment.id;
    perform app.insert_segments(v_appointment.id, v_appointment.salon_id, p_staff_id, v_item.service_id, p_starts_at, false);
  exception
    when exclusion_violation then
      raise exception 'slot taken' using errcode = '23P01';
  end;

  update public.appointment_items
  set staff_id = p_staff_id, duration_minutes = v_minutes
  where id = v_item.id;

  update public.appointments
  set starts_at = p_starts_at, ends_at = v_ends, sequence = sequence + 1
  where id = v_appointment.id;
end;
$$;

create or replace function public.import_data(p_salon_id uuid, p_kind text, p_rows jsonb)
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

      perform app.insert_segments(v_appointment, p_salon_id, v_staff, v_service, v_start, false);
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
