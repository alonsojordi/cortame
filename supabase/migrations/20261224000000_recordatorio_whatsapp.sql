-- Recordar las citas de mañana por WhatsApp a mano (RF-46, ADR 0049). El propio salón envía el
-- mensaje desde su WhatsApp (enlace «clic para chatear»): Cortame no envía nada ni usa la API de
-- WhatsApp. Al pulsar «Recordar por WhatsApp» el servidor crea un enlace de gestión nuevo para la
-- cita, guarda solo su hash y marca la cita como recordada, para no repetirla.

alter table public.appointments add column reminded_at timestamptz;

comment on column public.appointments.reminded_at is
  'Cuándo pulsó el salón «Recordar por WhatsApp» (RF-46). null si no se ha recordado.';

-- ---------------------------------------------------------------------------
-- Marcar la cita como recordada y guardar el enlace de gestión nuevo
-- ---------------------------------------------------------------------------
-- El token lo crea el servidor (256 bits aleatorios) y a la base de datos solo llega su SHA-256.
-- Sustituye al enlace anterior de la cita: el del email deja de valer, y no se intenta
-- recuperar. Solo citas activas que aún no han terminado; mismos permisos que mover o cancelar.
create function public.mark_appointment_reminded(p_appointment_id uuid, p_token_hash text)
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
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid token hash' using errcode = '22023';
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
  if v_appointment.status not in ('confirmed', 'pending') or v_appointment.ends_at <= pg_catalog.now() then
    raise exception 'appointment not active' using errcode = '55000';
  end if;

  update public.appointments
  set manage_token_hash = p_token_hash, reminded_at = pg_catalog.now()
  where id = v_appointment.id;
end;
$$;

comment on function public.mark_appointment_reminded(uuid, text) is
  'Guarda el hash del enlace de gestión nuevo y marca la cita como recordada por WhatsApp (RF-46). Mismos permisos que cancelar.';

revoke all on function public.mark_appointment_reminded(uuid, text) from public, anon;
grant execute on function public.mark_appointment_reminded(uuid, text) to authenticated;
