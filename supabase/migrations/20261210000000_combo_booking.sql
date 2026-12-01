-- Iteración 1 (prompt 10, segunda mitad): servicios combinados en una reserva.
-- Requisitos: RF-15, RF-11, RF-22, RF-37.
--
-- El servidor (de confianza) calcula el orden y los desfases de cada servicio con el motor de
-- `packages/core` (`findComboSlots`). Esta función no se fía de ese cálculo: vuelve a sacar los
-- tramos de cada servicio con `app.service_blocks`, comprueba que el cliente solo recibe una
-- fase activa a la vez y deja que la restricción de exclusión impida que un profesional tenga
-- dos fases activas a la vez. Ver ADR 0024.

create function public.book_combo(
  p_salon_id uuid,
  p_attempts jsonb,
  p_starts_at timestamptz,
  p_client_name text,
  p_client_phone text,
  p_client_email text,
  p_locale text default 'es',
  p_manage_token_hash text default null
)
returns table (appointment_id uuid, starts_at timestamptz, ends_at timestamptz)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_attempt jsonb;
  v_notice integer;
  v_client uuid;
  v_appointment uuid;
  v_name text := pg_catalog.btrim(p_client_name);
  v_email text := nullif(pg_catalog.lower(pg_catalog.btrim(p_client_email)), '');
  v_count integer;
  v_distinct integer;
  v_resolved integer;
  v_min_offset integer;
  v_span integer;
  v_clash boolean;
  v_item record;
  v_position integer;
  v_first uuid[];
begin
  if p_attempts is null or pg_catalog.jsonb_typeof(p_attempts) <> 'array'
     or pg_catalog.jsonb_array_length(p_attempts) not between 1 and 24 then
    raise exception 'between 1 and 24 attempts' using errcode = '22023';
  end if;
  if p_starts_at is null or p_starts_at <= pg_catalog.now() then
    raise exception 'start must be in the future' using errcode = '22023';
  end if;

  select s.booking_min_notice_minutes into v_notice
  from public.salons s where s.id = p_salon_id;
  if not found then
    raise exception 'service not bookable' using errcode = 'P0002';
  end if;
  if p_starts_at < pg_catalog.now() + pg_catalog.make_interval(mins => v_notice) then
    raise exception 'too soon' using errcode = '22023';
  end if;

  insert into public.clients (salon_id, name, phone, email, locale)
  values (p_salon_id, v_name, p_client_phone, v_email, p_locale)
  on conflict on constraint clients_phone_per_salon_key do nothing
  returning id into v_client;
  if v_client is null then
    select c.id into v_client from public.clients c
    where c.salon_id = p_salon_id and c.phone = p_client_phone;
  end if;

  for v_attempt in select e.value from pg_catalog.jsonb_array_elements(p_attempts) as e loop
    if pg_catalog.jsonb_typeof(v_attempt) <> 'array'
       or pg_catalog.jsonb_array_length(v_attempt) not between 2 and 4 then
      raise exception 'between 2 and 4 services' using errcode = '22023';
    end if;

    create temporary table if not exists pg_temp.combo_items (
      pos integer, service_id uuid, staff_id uuid, offset_minutes integer
    ) on commit drop;
    truncate pg_temp.combo_items;

    insert into pg_temp.combo_items (pos, service_id, staff_id, offset_minutes)
    select
      e.ordinality::integer,
      (e.value ->> 'service_id')::uuid,
      (e.value ->> 'staff_id')::uuid,
      (e.value ->> 'offset_minutes')::integer
    from pg_catalog.jsonb_array_elements(v_attempt) with ordinality as e;

    select pg_catalog.count(*), pg_catalog.count(distinct i.service_id), pg_catalog.min(i.offset_minutes)
    into v_count, v_distinct, v_min_offset
    from pg_temp.combo_items i;
    if v_distinct <> v_count then
      raise exception 'repeated service' using errcode = '22023';
    end if;
    if v_min_offset is distinct from 0
       or exists (select 1 from pg_temp.combo_items i where i.offset_minutes is null or i.offset_minutes > 1440) then
      raise exception 'invalid offsets' using errcode = '22023';
    end if;

    -- Todas las combinaciones ofrecen los mismos servicios que la primera.
    if v_first is null then
      select pg_catalog.array_agg(i.service_id order by i.service_id) into v_first from pg_temp.combo_items i;
    elsif v_first is distinct from (select pg_catalog.array_agg(i.service_id order by i.service_id) from pg_temp.combo_items i) then
      raise exception 'attempts differ in services' using errcode = '22023';
    end if;

    -- Todos los servicios existen, se pueden reservar online y los hace ese profesional.
    select pg_catalog.count(distinct i.pos) into v_resolved
    from pg_temp.combo_items i
    where exists (select 1 from app.service_blocks(p_salon_id, i.service_id, i.staff_id, true));
    if v_resolved <> v_count then
      raise exception 'service not bookable' using errcode = 'P0002';
    end if;

    -- El cliente solo puede recibir una fase activa a la vez.
    select exists (
      with act as (
        select i.pos, i.offset_minutes + b.offset_minutes as s, i.offset_minutes + b.offset_minutes + b.minutes as e
        from pg_temp.combo_items i
        cross join lateral app.service_blocks(p_salon_id, i.service_id, i.staff_id, true) b
        where b.kind = 'active'
      )
      select 1 from act x join act y on x.pos < y.pos and x.s < y.e and y.s < x.e
    ) into v_clash;
    if v_clash then
      raise exception 'overlapping active phases' using errcode = '22023';
    end if;

    select pg_catalog.max(i.offset_minutes + app.service_minutes(p_salon_id, i.service_id, i.staff_id, true))
    into v_span
    from pg_temp.combo_items i;

    begin
      insert into public.appointments (
        salon_id, client_id, status, source, starts_at, ends_at, privacy_accepted_at,
        manage_token_hash, locale, contact_name, contact_email
      )
      values (
        p_salon_id, v_client, 'confirmed', 'online', p_starts_at,
        p_starts_at + pg_catalog.make_interval(mins => v_span), pg_catalog.now(),
        p_manage_token_hash, p_locale, v_name, v_email
      )
      returning id into v_appointment;

      for v_item in
        select i.pos, i.service_id, i.staff_id, i.offset_minutes, s.name as service_name,
               app.service_minutes(p_salon_id, i.service_id, i.staff_id, true) as minutes
        from pg_temp.combo_items i
        join public.services s on s.id = i.service_id
        order by i.offset_minutes, i.pos
      loop
        v_position := coalesce(v_position, 0) + 1;
        insert into public.appointment_items (appointment_id, salon_id, position, service_id, staff_id, service_name, duration_minutes)
        values (v_appointment, p_salon_id, v_position, v_item.service_id, v_item.staff_id, v_item.service_name, v_item.minutes);

        perform app.insert_segments(
          v_appointment, p_salon_id, v_item.staff_id, v_item.service_id,
          p_starts_at + pg_catalog.make_interval(mins => v_item.offset_minutes), true
        );
      end loop;

      appointment_id := v_appointment;
      starts_at := p_starts_at;
      ends_at := p_starts_at + pg_catalog.make_interval(mins => v_span);
      return next;
      return;
    exception
      -- Otro cliente acaba de coger el hueco: se prueba la siguiente combinación.
      when exclusion_violation then
        v_position := null;
    end;
  end loop;

  raise exception 'slot taken' using errcode = '23P01';
end;
$$;

comment on function public.book_combo(uuid, jsonb, timestamptz, text, text, text, text, text) is
  'Reserva online de varios servicios (RF-15). Solo la ejecuta el servidor con service_role.';

revoke all on function public.book_combo(uuid, jsonb, timestamptz, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.book_combo(uuid, jsonb, timestamptz, text, text, text, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- Una cita con varios servicios no se mueve ni se cambia de hora desde el enlace
-- ---------------------------------------------------------------------------
-- `reschedule_appointment_by_token` y `move_appointment` solo conocen el primer servicio y
-- dejarían la cita a medias. Hasta que haya un cambio de hora para combinadas (docs/06), la
-- defensa está aquí: cualquier cambio de hora de una cita con más de un servicio se rechaza.
create function app.block_combo_move()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.starts_at is distinct from old.starts_at
     and (select pg_catalog.count(*) from public.appointment_items i where i.appointment_id = new.id) > 1 then
    raise exception 'combo appointment cannot be moved' using errcode = '55000';
  end if;
  return new;
end;
$$;

revoke all on function app.block_combo_move() from public;

create trigger appointments_block_combo_move
  before update of starts_at on public.appointments
  for each row execute function app.block_combo_move();

-- Las funciones de mover borran los tramos antes de recrearlos y solo recrean los del primer
-- servicio: con la misma hora, el disparador de arriba no saltaría y la cita perdería tramos.
-- Borrar tramos de una cita que sigue existiendo y tiene varios servicios se rechaza; el
-- borrado en cascada al borrar la cita (o el salón) sigue funcionando.
create function app.block_combo_segment_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.appointments a where a.id = old.appointment_id
  ) and (
    select pg_catalog.count(*) from public.appointment_items i where i.appointment_id = old.appointment_id
  ) > 1 then
    raise exception 'combo appointment cannot be moved' using errcode = '55000';
  end if;
  return old;
end;
$$;

revoke all on function app.block_combo_segment_delete() from public;

create trigger appointment_segments_block_combo_delete
  before delete on public.appointment_segments
  for each row execute function app.block_combo_segment_delete();
