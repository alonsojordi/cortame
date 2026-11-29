-- Gestionar la cita sin cuenta (RF-35): enlace secreto para ver, cancelar o cambiar la cita.
-- Requisitos: RF-35, RF-37, RF-22, RNF-20.
--
-- El enlace lleva un token aleatorio de 256 bits. En la base de datos solo se guarda su hash
-- SHA-256 (CLAUDE.md, seguridad). Quien tiene el enlace puede gestionar esa cita y nada más.
-- Las funciones solo las ejecuta el servidor con service_role, igual que book_appointment.

-- ---------------------------------------------------------------------------
-- Columnas nuevas en appointments
-- ---------------------------------------------------------------------------
alter table public.appointments
  -- Hash SHA-256 en hexadecimal del token del enlace de gestión. null en citas sin enlace.
  add column manage_token_hash text
    constraint appointments_manage_token_hash_format
      check (manage_token_hash is null or manage_token_hash ~ '^[0-9a-f]{64}$'),
  -- Idioma en que se hizo la reserva: el de los correos y de la página de gestión.
  add column locale text not null default 'es'
    constraint appointments_locale_known check (locale in ('es', 'ca', 'en', 'de', 'ar')),
  -- Sube en cada cambio de hora. El archivo .ics lo usa para que el calendario actualice
  -- el evento en lugar de crear otro (RFC 5545, SEQUENCE).
  add column sequence integer not null default 0
    constraint appointments_sequence_positive check (sequence >= 0),
  add column cancelled_at timestamptz,
  add constraint appointments_manage_token_hash_key unique (manage_token_hash);

comment on column public.appointments.manage_token_hash is
  'SHA-256 (hex) del token del enlace de gestión (RF-35). El token en claro nunca se guarda.';

-- ---------------------------------------------------------------------------
-- Minutos que ocupa un servicio a un profesional
-- ---------------------------------------------------------------------------
-- Todas las fases + el ajuste del profesional + la limpieza. null si el profesional no hace
-- el servicio, está inactivo o el servicio ya no se puede reservar online.
create function app.occupied_minutes(p_salon_id uuid, p_service_id uuid, p_staff_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select (
    (select pg_catalog.sum(p.duration_minutes) from public.service_phases p where p.service_id = s.id)
    + ss.extra_minutes + s.buffer_minutes
  )::integer
  from public.services s
  join public.staff_services ss on ss.service_id = s.id and ss.salon_id = s.salon_id
  join public.staff st on st.id = ss.staff_id and st.active
  where s.id = p_service_id and s.salon_id = p_salon_id
    and s.active and s.online_bookable
    and ss.staff_id = p_staff_id
    and exists (select 1 from public.service_phases p where p.service_id = s.id)
$$;

revoke all on function app.occupied_minutes(uuid, uuid, uuid) from public;

-- ---------------------------------------------------------------------------
-- book_appointment guarda también el hash del token y el idioma
-- ---------------------------------------------------------------------------
drop function public.book_appointment(uuid, uuid, uuid[], timestamptz, text, text, text, text);

create function public.book_appointment(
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
begin
  if p_staff_ids is null or pg_catalog.cardinality(p_staff_ids) not between 1 and 30 then
    raise exception 'between 1 and 30 staff' using errcode = '22023';
  end if;
  if p_starts_at is null or p_starts_at <= pg_catalog.now() then
    raise exception 'start must be in the future' using errcode = '22023';
  end if;

  select s.* into v_service
  from public.services s
  where s.id = p_service_id and s.salon_id = p_salon_id and s.active and s.online_bookable
    and exists (select 1 from public.service_phases p where p.service_id = s.id);
  if not found then
    raise exception 'service not bookable' using errcode = 'P0002';
  end if;

  -- El móvil identifica al cliente dentro del salón. Si ya existe, no se cambian sus datos
  -- desde una página pública: así nadie puede reescribir el nombre de otra persona.
  insert into public.clients (salon_id, name, phone, email, locale)
  values (p_salon_id, pg_catalog.btrim(p_client_name), p_client_phone,
          pg_catalog.lower(pg_catalog.btrim(p_client_email)), p_locale)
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
        manage_token_hash, locale
      )
      values (
        p_salon_id, v_client, 'confirmed', 'online', p_starts_at, v_ends, pg_catalog.now(),
        p_manage_token_hash, p_locale
      )
      returning id into v_appointment;

      insert into public.appointment_items (appointment_id, salon_id, position, service_id, staff_id, service_name, duration_minutes)
      values (v_appointment, p_salon_id, 1, v_service.id, v_staff, v_service.name, v_minutes);

      insert into public.appointment_segments (appointment_id, salon_id, staff_id, during, kind)
      values (v_appointment, p_salon_id, v_staff, pg_catalog.tstzrange(p_starts_at, v_ends, '[)'), 'active');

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

comment on function public.book_appointment(uuid, uuid, uuid[], timestamptz, text, text, text, text, text) is
  'Reserva pública (RF-31, RF-33, RF-37). Solo la ejecuta el servidor con service_role.';

revoke all on function public.book_appointment(uuid, uuid, uuid[], timestamptz, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.book_appointment(uuid, uuid, uuid[], timestamptz, text, text, text, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- Cancelar desde el enlace
-- ---------------------------------------------------------------------------
-- Errores: P0002 si el enlace no es de ninguna cita; 55000 si ya está cancelada o
-- terminada; 22023 si falta menos de la antelación mínima. Al cancelar, el trigger
-- appointments_release_cancelled libera el hueco al momento.
create function public.cancel_appointment_by_token(
  p_token_hash text,
  p_min_notice_minutes integer
)
returns table (appointment_id uuid, starts_at timestamptz)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_appointment public.appointments%rowtype;
begin
  if p_min_notice_minutes is null or p_min_notice_minutes not between 0 and 10080 then
    raise exception 'invalid notice' using errcode = '22023';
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

  update public.appointments
  set status = 'cancelled', cancelled_at = pg_catalog.now()
  where id = v_appointment.id;

  appointment_id := v_appointment.id;
  starts_at := v_appointment.starts_at;
  return next;
end;
$$;

comment on function public.cancel_appointment_by_token(text, integer) is
  'Cancela la cita del enlace de gestión (RF-35). Solo la ejecuta el servidor con service_role.';

revoke all on function public.cancel_appointment_by_token(text, integer) from public, anon, authenticated;
grant execute on function public.cancel_appointment_by_token(text, integer) to service_role;

-- ---------------------------------------------------------------------------
-- Cambiar de día u hora desde el enlace
-- ---------------------------------------------------------------------------
-- Mismo servicio; profesional entre los indicados, en orden (igual que "me da igual").
-- Todo va en una transacción: si el hueco nuevo está ocupado, la cita sigue como estaba.
-- Errores: los de cancelar, más 23P01 si el hueco nuevo está cogido y P0002 si el servicio
-- ya no se puede reservar online.
create function public.reschedule_appointment_by_token(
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

      insert into public.appointment_segments (appointment_id, salon_id, staff_id, during, kind)
      values (v_appointment.id, v_appointment.salon_id, v_staff,
              pg_catalog.tstzrange(p_starts_at, v_ends, '[)'), 'active');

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

comment on function public.reschedule_appointment_by_token(text, uuid[], timestamptz, integer) is
  'Cambia la hora de la cita del enlace de gestión (RF-35, RF-37). Solo la ejecuta el servidor con service_role.';

revoke all on function public.reschedule_appointment_by_token(text, uuid[], timestamptz, integer) from public, anon, authenticated;
grant execute on function public.reschedule_appointment_by_token(text, uuid[], timestamptz, integer) to service_role;
