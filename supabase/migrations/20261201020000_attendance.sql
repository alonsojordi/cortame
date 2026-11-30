-- Modo silla, primera parte (RF-26, RF-23): marcar desde el salón que el cliente ha
-- llegado o que no ha venido, y deshacerlo si fue un error. "Ha llegado" no es un estado
-- nuevo: la cita sigue confirmada y se guarda la hora de llegada.

alter table public.appointments add column arrived_at timestamptz;

comment on column public.appointments.arrived_at is
  'Cuándo marcó el salón que el cliente ha llegado (RF-26). null si no se ha marcado.';

-- ---------------------------------------------------------------------------
-- Marcar la asistencia de una cita
--   arrived : ha llegado (solo citas activas que empiezan en menos de una hora o ya)
--   no_show : no ha venido (solo citas activas que ya han empezado)
--   undo    : deshace lo anterior y la cita vuelve a estar confirmada (marcar la llegada
--             también confirma una cita pendiente: el cliente está en el salón)
-- ---------------------------------------------------------------------------
create function public.set_appointment_attendance(p_appointment_id uuid, p_action text)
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
  if p_action is null or p_action not in ('arrived', 'no_show', 'undo') then
    raise exception 'invalid action' using errcode = '22023';
  end if;

  select a.* into v_appointment from public.appointments a where a.id = p_appointment_id for update;
  if not found then
    raise exception 'appointment not found' using errcode = 'P0002';
  end if;
  select i.staff_id into v_staff from public.appointment_items i
  where i.appointment_id = v_appointment.id order by i.position limit 1;
  if not app.can_manage_agenda(v_appointment.salon_id, v_staff) then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  if p_action = 'undo' then
    -- Solo se deshace una llegada de una cita aún activa, o un "no ha venido". Una cita
    -- cancelada o terminada no vuelve a estar activa: sus tramos ya no bloquean el hueco.
    if not (
      v_appointment.status = 'no_show'
      or (v_appointment.status in ('confirmed', 'pending') and v_appointment.arrived_at is not null)
    ) then
      raise exception 'nothing to undo' using errcode = '55000';
    end if;
    update public.appointments
    set status = 'confirmed', arrived_at = null
    where id = v_appointment.id;
    return;
  end if;

  if v_appointment.status not in ('confirmed', 'pending') then
    raise exception 'appointment not active' using errcode = '55000';
  end if;

  if p_action = 'arrived' then
    if v_appointment.starts_at > pg_catalog.now() + interval '1 hour' then
      raise exception 'too early' using errcode = '55000';
    end if;
    update public.appointments
    set arrived_at = pg_catalog.now(), status = 'confirmed'
    where id = v_appointment.id;
  else
    if v_appointment.starts_at > pg_catalog.now() then
      raise exception 'not started' using errcode = '55000';
    end if;
    update public.appointments
    set status = 'no_show', arrived_at = null
    where id = v_appointment.id;
  end if;
end;
$$;

comment on function public.set_appointment_attendance(uuid, text) is
  'Ha llegado, no ha venido o deshacer, desde la agenda (RF-26). Mismos permisos que cancelar.';

revoke all on function public.set_appointment_attendance(uuid, text) from public, anon;
grant execute on function public.set_appointment_attendance(uuid, text) to authenticated;
