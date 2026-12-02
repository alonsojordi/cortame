-- Reservar con móvil o con email: basta uno de los dos (RF-33, RGPD art. 5.1.c).
-- Mucha gente no tiene correo o prefiere no darlo, y otra no quiere dar el móvil. La reserva
-- pública y la cita apuntada desde la agenda piden al menos uno; el otro es opcional. Ver
-- ADR 0025.
--
-- La ficha del cliente se identifica por el móvil (único en el salón). Sin móvil, por el
-- email: una ficha sin móvil es única por (salón, email). Una reserva con móvil nunca se
-- engancha a una ficha por el email, para que dar un correo ajeno no mezcle a dos personas.

alter table public.clients alter column phone drop not null;

alter table public.clients
  add constraint clients_has_contact check (phone is not null or email is not null);

create unique index clients_email_without_phone_key
  on public.clients (salon_id, email)
  where phone is null;

-- ---------------------------------------------------------------------------
-- Buscar o crear la ficha
-- ---------------------------------------------------------------------------
-- Una sola función para las tres entradas de citas (reserva, combinada y agenda), que
-- hasta ahora repetían el mismo bloque. Si la ficha ya existe no se toca: desde una página
-- pública nadie reescribe los datos de otra persona (ADR 0019).
create function app.find_or_create_client(
  p_salon_id uuid,
  p_name text,
  p_phone text,
  p_email text,
  p_locale text
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_client uuid;
begin
  if p_phone is null and p_email is null then
    raise exception 'phone or email required' using errcode = '22023';
  end if;

  if p_phone is not null then
    insert into public.clients (salon_id, name, phone, email, locale)
    values (p_salon_id, p_name, p_phone, p_email, p_locale)
    on conflict on constraint clients_phone_per_salon_key do nothing
    returning id into v_client;
    if v_client is null then
      select c.id into v_client from public.clients c
      where c.salon_id = p_salon_id and c.phone = p_phone;
    end if;
  else
    insert into public.clients (salon_id, name, email, locale)
    values (p_salon_id, p_name, p_email, p_locale)
    on conflict (salon_id, email) where phone is null do nothing
    returning id into v_client;
    if v_client is null then
      select c.id into v_client from public.clients c
      where c.salon_id = p_salon_id and c.email = p_email and c.phone is null;
    end if;
  end if;
  -- La ficha pudo unirse o suprimirse justo entre el insert y el select: que reintente.
  if v_client is null then
    raise exception 'client changed, retry' using errcode = '40001';
  end if;
  return v_client;
end;
$$;

revoke all on function app.find_or_create_client(uuid, text, text, text, text) from public, anon, authenticated;


-- ---------------------------------------------------------------------------
-- Reserva pública
-- ---------------------------------------------------------------------------
create or replace function public.book_appointment(
  p_salon_id uuid,
  p_service_id uuid,
  p_staff_ids uuid[],
  p_starts_at timestamptz,
  p_client_name text,
  p_client_phone text default null,
  p_client_email text default null,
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
  v_phone text := nullif(pg_catalog.btrim(p_client_phone), '');
  v_notice integer;
begin
  if v_phone is null and v_email is null then
    raise exception 'phone or email required' using errcode = '22023';
  end if;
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
  v_client := app.find_or_create_client(p_salon_id, v_name, v_phone, v_email, p_locale);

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

-- Reserva combinada (RF-15)
create or replace function public.book_combo(
  p_salon_id uuid,
  p_attempts jsonb,
  p_starts_at timestamptz,
  p_client_name text,
  p_client_phone text default null,
  p_client_email text default null,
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
  v_phone text := nullif(pg_catalog.btrim(p_client_phone), '');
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
  if v_phone is null and v_email is null then
    raise exception 'phone or email required' using errcode = '22023';
  end if;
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

  v_client := app.find_or_create_client(p_salon_id, v_name, v_phone, v_email, p_locale);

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

-- ---------------------------------------------------------------------------
-- Cita apuntada desde la agenda
-- ---------------------------------------------------------------------------
create or replace function public.create_manual_appointment(
  p_salon_id uuid,
  p_service_id uuid,
  p_staff_id uuid,
  p_starts_at timestamptz,
  p_client_name text,
  p_client_phone text default null,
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
  v_phone text := nullif(pg_catalog.btrim(p_client_phone), '');
begin
  if v_phone is null and v_email is null then
    raise exception 'phone or email required' using errcode = '22023';
  end if;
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

  v_client := app.find_or_create_client(p_salon_id, v_name, v_phone, v_email, v_locale);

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

-- ---------------------------------------------------------------------------
-- Editar y unir fichas
-- ---------------------------------------------------------------------------
-- 23505 si otro cliente del salón ya tiene ese móvil, o ese email cuando no tiene móvil.
create or replace function public.update_client_contact(
  p_client_id uuid,
  p_name text,
  p_phone text default null,
  p_email text default null
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_client public.clients%rowtype;
  v_name text := pg_catalog.btrim(coalesce(p_name, ''));
  v_email text := nullif(pg_catalog.lower(pg_catalog.btrim(coalesce(p_email, ''))), '');
  v_phone text := nullif(pg_catalog.btrim(coalesce(p_phone, '')), '');
begin
  select c.* into v_client from public.clients c where c.id = p_client_id for update;
  if not found then
    raise exception 'client not found' using errcode = 'P0002';
  end if;
  if not app.can_manage_clients(v_client.salon_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if v_client.anonymized_at is not null then
    raise exception 'client erased' using errcode = '55000';
  end if;
  if pg_catalog.char_length(v_name) not between 1 and 80 then
    raise exception 'invalid name' using errcode = '22023';
  end if;
  -- El móvil es opcional si hay email. El prefijo +999 está reservado a los móviles ficticios
  -- de las fichas suprimidas.
  if v_phone is not null and (v_phone !~ '^\+[1-9][0-9]{6,14}$' or v_phone like '+999%') then
    raise exception 'invalid phone' using errcode = '22023';
  end if;
  if v_email is not null and (
    pg_catalog.char_length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
  ) then
    raise exception 'invalid email' using errcode = '22023';
  end if;

  if v_phone is null and v_email is null then
    raise exception 'phone or email required' using errcode = '22023';
  end if;

  update public.clients
  set name = v_name, phone = v_phone, email = v_email
  where id = v_client.id;
end;
$$;

create or replace function public.merge_clients(p_keep_id uuid, p_remove_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_keep public.clients%rowtype;
  v_remove public.clients%rowtype;
  v_notes text;
begin
  if p_keep_id is null or p_remove_id is null or p_keep_id = p_remove_id then
    raise exception 'two different clients' using errcode = '22023';
  end if;

  -- Se bloquean en un orden fijo para que dos uniones a la vez no se bloqueen entre sí.
  perform 1 from public.clients c
  where c.id in (p_keep_id, p_remove_id)
  order by c.id
  for update;

  select c.* into v_keep from public.clients c where c.id = p_keep_id;
  select c.* into v_remove from public.clients c where c.id = p_remove_id;
  if v_keep.id is null or v_remove.id is null or v_keep.salon_id <> v_remove.salon_id then
    raise exception 'client not found' using errcode = 'P0002';
  end if;
  if not app.can_manage_clients(v_keep.salon_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if v_keep.anonymized_at is not null or v_remove.anonymized_at is not null then
    raise exception 'client erased' using errcode = '55000';
  end if;

  v_notes := nullif(
    pg_catalog.concat_ws(E'\n\n', v_keep.notes, v_remove.notes), ''
  );

  update public.appointments set client_id = v_keep.id where client_id = v_remove.id;
  update public.client_notes set client_id = v_keep.id where client_id = v_remove.id;
  delete from public.clients where id = v_remove.id;
  update public.clients
  set notes = pg_catalog.left(v_notes, 2000),
      phone = coalesce(v_keep.phone, v_remove.phone),
      email = coalesce(v_keep.email, v_remove.email)
  where id = v_keep.id;
end;
$$;
