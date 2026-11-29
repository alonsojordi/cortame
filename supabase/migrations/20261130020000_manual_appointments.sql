-- Citas apuntadas por el salón (RF-21, RF-28): crear, mover y cancelar desde la agenda.
-- Requisitos: RF-21, RF-22, RF-04, RNF-10.
--
-- Permisos (RF-04):
-- - Propietario y recepción gestionan las citas de todo el salón.
-- - Un profesional solo las suyas: las del registro de staff enlazado a su cuenta.
-- - El propietario con MFA activada necesita la sesión con MFA (ADR 0007).
--
-- Las tablas de citas siguen sin escritura directa para nadie: todo pasa por estas
-- funciones, que comprueban el permiso y dejan que la restricción de exclusión impida
-- el solape (RF-22).

-- ---------------------------------------------------------------------------
-- Minutos que ocupa un servicio a un profesional, también para servicios no online
-- ---------------------------------------------------------------------------
create function app.service_minutes(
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
  select (
    (select pg_catalog.sum(p.duration_minutes) from public.service_phases p where p.service_id = s.id)
    + ss.extra_minutes + s.buffer_minutes
  )::integer
  from public.services s
  join public.staff_services ss on ss.service_id = s.id and ss.salon_id = s.salon_id
  join public.staff st on st.id = ss.staff_id and st.active
  where s.id = p_service_id and s.salon_id = p_salon_id
    and s.active and (s.online_bookable or not p_require_online)
    and ss.staff_id = p_staff_id
    and exists (select 1 from public.service_phases p where p.service_id = s.id)
$$;

revoke all on function app.service_minutes(uuid, uuid, uuid, boolean) from public;

-- La de la reserva online pasa a ser un atajo de la general.
create or replace function app.occupied_minutes(p_salon_id uuid, p_service_id uuid, p_staff_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select app.service_minutes(p_salon_id, p_service_id, p_staff_id, true)
$$;

-- ---------------------------------------------------------------------------
-- ¿Puede la persona gestionar la agenda de este profesional?
-- ---------------------------------------------------------------------------
create function app.can_manage_agenda(p_salon_id uuid, p_staff_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    app.has_role(p_salon_id, array['reception']::public.membership_role[])
    or (app.has_role(p_salon_id, array['owner']::public.membership_role[]) and app.owner_mfa_ok())
    or (
      app.has_role(p_salon_id, array['staff']::public.membership_role[])
      and exists (
        select 1 from public.staff st
        where st.id = p_staff_id and st.salon_id = p_salon_id
          and st.user_id = (select auth.uid())
      )
    )
$$;

revoke all on function app.can_manage_agenda(uuid, uuid) from public, anon;
grant execute on function app.can_manage_agenda(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Crear una cita desde la agenda
-- ---------------------------------------------------------------------------
-- p_walk_in: el cliente está en el salón sin cita (RF-28).
-- Errores: 42501 sin permiso; P0002 si el profesional no hace el servicio; 23P01 si el
-- hueco está ocupado; 22023 si los datos no valen.
create function public.create_manual_appointment(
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
  values (p_salon_id, pg_catalog.btrim(p_client_name), p_client_phone,
          nullif(pg_catalog.lower(pg_catalog.btrim(p_client_email)), ''), v_locale)
  on conflict on constraint clients_phone_per_salon_key do nothing
  returning id into v_client;
  if v_client is null then
    select c.id into v_client from public.clients c
    where c.salon_id = p_salon_id and c.phone = p_client_phone;
  end if;

  insert into public.appointments (salon_id, client_id, status, source, starts_at, ends_at, locale)
  values (p_salon_id, v_client, 'confirmed',
          case when p_walk_in then 'walk_in' else 'manual' end::public.appointment_source,
          p_starts_at, v_ends, v_locale)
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

comment on function public.create_manual_appointment(uuid, uuid, uuid, timestamptz, text, text, text, boolean) is
  'Cita apuntada por el salón (RF-21, RF-28). Comprueba el permiso con app.can_manage_agenda.';

revoke all on function public.create_manual_appointment(uuid, uuid, uuid, timestamptz, text, text, text, boolean) from public, anon;
grant execute on function public.create_manual_appointment(uuid, uuid, uuid, timestamptz, text, text, text, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Mover una cita (otra hora y, si se quiere, otro profesional)
-- ---------------------------------------------------------------------------
create function public.move_appointment(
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
    insert into public.appointment_segments (appointment_id, salon_id, staff_id, during, kind)
    values (v_appointment.id, v_appointment.salon_id, p_staff_id,
            pg_catalog.tstzrange(p_starts_at, v_ends, '[)'), 'active');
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

comment on function public.move_appointment(uuid, uuid, timestamptz) is
  'Mueve una cita desde la agenda (RF-21, RF-22). Comprueba el permiso con app.can_manage_agenda.';

revoke all on function public.move_appointment(uuid, uuid, timestamptz) from public, anon;
grant execute on function public.move_appointment(uuid, uuid, timestamptz) to authenticated;

-- ---------------------------------------------------------------------------
-- Cancelar una cita desde la agenda
-- ---------------------------------------------------------------------------
create function public.cancel_appointment(p_appointment_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_appointment public.appointments%rowtype;
  v_staff uuid;
begin
  select a.* into v_appointment from public.appointments a where a.id = p_appointment_id for update;
  if not found then
    raise exception 'appointment not found' using errcode = 'P0002';
  end if;
  select i.staff_id into v_staff from public.appointment_items i
  where i.appointment_id = v_appointment.id order by i.position limit 1;
  if not app.can_manage_agenda(v_appointment.salon_id, v_staff) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if v_appointment.status not in ('confirmed', 'pending') then
    raise exception 'appointment not active' using errcode = '55000';
  end if;

  update public.appointments
  set status = 'cancelled', cancelled_at = pg_catalog.now()
  where id = v_appointment.id;
end;
$$;

comment on function public.cancel_appointment(uuid) is
  'Cancela una cita desde la agenda (RF-21). El trigger libera el hueco al momento.';

revoke all on function public.cancel_appointment(uuid) from public, anon;
grant execute on function public.cancel_appointment(uuid) to authenticated;
