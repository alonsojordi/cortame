-- Datos de contacto de cada cita (RF-33, RF-24). Corrige un fallo de privacidad.
-- Requisitos: RF-24, RF-33, RF-34, RF-35, RNF-41 · RGPD art. 5.1.f y 25 · ADR 0019.
--
-- Antes, una reserva con el móvil de una ficha que ya existía se enlazaba con esa ficha y
-- el correo de confirmación salía al email guardado en ella; la página /cita/<token>
-- saludaba con el nombre guardado. Quien reservaba con el móvil de otra persona podía
-- hacer que le llegaran a ella correos con datos de la cita, o ver su nombre.
--
-- Ahora:
-- - La cita sigue enlazada con la ficha del móvil dentro del salón (RF-24).
-- - El nombre y el email que se escriben al reservar se guardan en la propia cita
--   (contact_name, contact_email). Son los únicos que usan el correo, el .ics y la página
--   de gestión.
-- - Reservar no cambia la ficha. Solo la cambia el salón.

-- ---------------------------------------------------------------------------
-- Columnas nuevas
-- ---------------------------------------------------------------------------
alter table public.appointments
  add column contact_name text
    constraint appointments_contact_name_length check (char_length(contact_name) between 1 and 80),
  add column contact_email text
    constraint appointments_contact_email_format check (
      contact_email is null
      or (char_length(contact_email) <= 254 and contact_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')
    );

comment on column public.appointments.contact_name is
  'Nombre que se dio al hacer esta cita. Es el que ve quien tiene el enlace de gestión (ADR 0019).';
comment on column public.appointments.contact_email is
  'Email que se dio al hacer esta cita. Los correos de la cita solo van aquí (ADR 0019).';

-- Citas que ya existían: el nombre, el de su ficha (lo que ya se mostraba). El email solo
-- en la primera cita de cada ficha, porque la ficha se creó con los datos de esa reserva;
-- en las demás no se sabe qué email se escribió y no se envía nada.
update public.appointments a
set contact_name = c.name
from public.clients c
where c.id = a.client_id;

update public.appointments a
set contact_email = c.email
from public.clients c
where c.id = a.client_id
  and c.email is not null
  and a.id = (
    select first.id from public.appointments first
    where first.client_id = c.id
    order by first.created_at, first.id
    limit 1
  );

alter table public.appointments alter column contact_name set not null;

-- ---------------------------------------------------------------------------
-- Reserva pública
-- ---------------------------------------------------------------------------
-- Misma firma: se conservan los permisos (solo service_role).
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

-- ---------------------------------------------------------------------------
-- Citas apuntadas por el salón
-- ---------------------------------------------------------------------------
-- Igual que la reserva pública: el nombre y el email que se escriben valen para esta cita.
-- La ficha que ya existe no se cambia desde aquí; se editará en la ficha del cliente.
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
    insert into public.appointment_segments (appointment_id, salon_id, staff_id, during, kind)
    values (v_appointment, p_salon_id, p_staff_id, pg_catalog.tstzrange(p_starts_at, v_ends, '[)'), 'active');
  exception
    when exclusion_violation then
      raise exception 'slot taken' using errcode = '23P01';
  end;

  return v_appointment;
end;
$$;

-- ---------------------------------------------------------------------------
-- Citas que el salón crea sin pasar por estas funciones (la demo)
-- ---------------------------------------------------------------------------
-- Si una cita del salón (manual o sin cita) llega sin nombre de contacto, lleva el de su
-- ficha, que la escribió el propio salón. Una reserva online nunca: sin nombre, la
-- restricción not null la rechaza. El email nunca se copia de la ficha.
create function app.default_appointment_contact()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.contact_name is null and new.source <> 'online' then
    select c.name into new.contact_name
    from public.clients c
    where c.id = new.client_id and c.salon_id = new.salon_id;
  end if;
  return new;
end;
$$;

revoke all on function app.default_appointment_contact() from public;

create trigger appointments_default_contact
  before insert on public.appointments
  for each row execute function app.default_appointment_contact();
