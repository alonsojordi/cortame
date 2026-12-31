-- Confirmación activa (RF-43, ADR 0055): quien tiene el enlace de gestión de su cita (el del
-- email o el que el salón manda por WhatsApp, RF-46) pulsa «Confirmo que voy» y el salón lo ve.
-- Solo guarda cuándo confirmó; no cambia el estado de la cita ni envía nada.

alter table public.appointments add column confirmed_at timestamptz;

comment on column public.appointments.confirmed_at is
  'Cuándo confirmó el cliente su asistencia desde el enlace de gestión (RF-43). null si no ha confirmado.';

-- Errores: P0002 si el enlace no es de ninguna cita; 55000 si la cita está cancelada o ya terminó.
-- Confirmar dos veces no hace nada (conserva la primera hora). Solo la ejecuta el servidor con
-- service_role, igual que cancelar o cambiar desde el enlace.
create function public.confirm_appointment_by_token(p_token_hash text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_appointment public.appointments%rowtype;
begin
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid token hash' using errcode = '22023';
  end if;

  select a.* into v_appointment
  from public.appointments a
  where a.manage_token_hash = p_token_hash
  for update;
  if not found then
    raise exception 'appointment not found' using errcode = 'P0002';
  end if;
  if v_appointment.status not in ('confirmed', 'pending') or v_appointment.ends_at <= pg_catalog.now() then
    raise exception 'appointment not active' using errcode = '55000';
  end if;

  update public.appointments
  set confirmed_at = coalesce(v_appointment.confirmed_at, pg_catalog.now())
  where id = v_appointment.id;
end;
$$;

comment on function public.confirm_appointment_by_token(text) is
  'Marca la cita del enlace de gestión como confirmada por el cliente (RF-43). Solo la ejecuta el servidor con service_role.';

revoke all on function public.confirm_appointment_by_token(text) from public, anon, authenticated;
grant execute on function public.confirm_appointment_by_token(text) to service_role;

-- Si la cita cambia de hora (el cliente desde su enlace o el salón desde la agenda), la
-- confirmación anterior ya no vale: el cliente no ha confirmado la hora nueva.
create function app.clear_confirmation_on_move()
returns trigger
language plpgsql
volatile
set search_path = ''
as $$
begin
  if new.starts_at is distinct from old.starts_at then
    new.confirmed_at := null;
  end if;
  return new;
end;
$$;

revoke all on function app.clear_confirmation_on_move() from public;

create trigger appointments_clear_confirmation_on_move
  before update of starts_at on public.appointments
  for each row execute function app.clear_confirmation_on_move();
