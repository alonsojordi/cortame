-- «Ocupado hasta»: el profesional avisa de que atiende a alguien en persona, sin cita,
-- hasta una hora. Ese tramo se quita de los huecos que ve el cliente (ADR 0046).
-- Requisitos: RF-12, RF-28. Reutiliza time_off: la disponibilidad pública y la agenda ya
-- lo leen. Caduca solo: pasada la hora, el tramo ya no cuenta.

alter table public.time_off
  add column kind text not null default 'absence'
    constraint time_off_kind_check check (kind in ('absence', 'busy'));

comment on column public.time_off.kind is
  'absence = ausencia o bloqueo (RF-12); busy = «Ocupado hasta» desde el panel (ADR 0046).';

-- ---------------------------------------------------------------------------
-- public.set_busy_until: ocupado desde ahora hasta p_until (como mucho 12 horas)
-- Errores: 42501 sin permiso (o profesional de otro salón); 22023 si la hora no vale.
-- ---------------------------------------------------------------------------
create function public.set_busy_until(p_staff_id uuid, p_until timestamptz)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_salon uuid;
  v_id uuid;
begin
  select st.salon_id into v_salon from public.staff st where st.id = p_staff_id;
  -- Mismo error si no existe o no se puede gestionar: no se revela nada de otros salones.
  if v_salon is null or not app.can_manage_agenda(v_salon, p_staff_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_until is null
      or p_until <= pg_catalog.now() + interval '1 minute'
      or p_until > pg_catalog.now() + interval '12 hours' then
    raise exception 'invalid time' using errcode = '22023';
  end if;

  -- Una sola marca por profesional: el bloqueo evita que dos llamadas a la vez inserten
  -- dos, y se borran también las caducadas para que no se acumulen.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_staff_id::text, 4));
  delete from public.time_off t
  where t.staff_id = p_staff_id and t.kind = 'busy';

  insert into public.time_off (salon_id, staff_id, during, all_day, kind)
  values (
    v_salon,
    p_staff_id,
    pg_catalog.tstzrange(pg_catalog.now(), p_until, '[)'),
    false,
    'busy'
  )
  returning id into v_id;
  return v_id;
end;
$$;

comment on function public.set_busy_until(uuid, timestamptz) is
  '«Ocupado hasta»: bloquea al profesional desde ahora hasta p_until (máx. 12 h). ADR 0046.';

revoke all on function public.set_busy_until(uuid, timestamptz) from public, anon;
grant execute on function public.set_busy_until(uuid, timestamptz) to authenticated;

-- ---------------------------------------------------------------------------
-- public.clear_busy: quita la marca antes de la hora
-- ---------------------------------------------------------------------------
create function public.clear_busy(p_staff_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_salon uuid;
begin
  select st.salon_id into v_salon from public.staff st where st.id = p_staff_id;
  if v_salon is null or not app.can_manage_agenda(v_salon, p_staff_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  delete from public.time_off t
  where t.staff_id = p_staff_id and t.kind = 'busy';
end;
$$;

comment on function public.clear_busy(uuid) is
  'Quita el «Ocupado hasta» de un profesional (ADR 0046).';

revoke all on function public.clear_busy(uuid) from public, anon;
grant execute on function public.clear_busy(uuid) to authenticated;
