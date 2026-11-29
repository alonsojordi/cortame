-- Citas con anti-solape garantizado en Postgres (RF-22, RF-37) y la reserva pública sin
-- cuenta (RF-31, RF-33). Requisitos: RF-22, RF-31, RF-33, RF-37, RNF-10, RNF-11, RNF-22.
--
-- En esta primera versión un servicio ocupa al profesional entero (todas sus fases y el
-- margen de limpieza): cada cita tiene un único tramo `active`. Aprovechar la exposición
-- (RF-14) y los servicios combinados (RF-15) llegarán después sin cambiar las tablas.

-- La restricción de exclusión necesita comparar uuid con `=` dentro de un índice GiST.
-- https://www.postgresql.org/docs/current/btree-gist.html
create extension if not exists btree_gist with schema extensions;

create type public.appointment_status as enum (
  'pending', 'confirmed', 'cancelled', 'completed', 'no_show'
);
create type public.appointment_source as enum ('online', 'manual', 'walk_in');

-- ---------------------------------------------------------------------------
-- Clientes (por salón)
-- ---------------------------------------------------------------------------
create table public.clients (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references public.salons (id) on delete cascade,
  name text not null
    constraint clients_name_length check (char_length(name) between 1 and 80),
  -- Móvil en E.164 (+34600111222). Identifica al cliente dentro del salón.
  phone text not null
    constraint clients_phone_e164 check (phone ~ '^\+[1-9][0-9]{6,14}$'),
  email text
    constraint clients_email_format check (
      email is null or (char_length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')
    ),
  locale text not null default 'es'
    constraint clients_locale_format check (locale ~ '^[a-z]{2}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint clients_phone_per_salon_key unique (salon_id, phone),
  constraint clients_id_salon_key unique (id, salon_id)
);

comment on table public.clients is 'Clientes de cada salón (RF-24). El móvil es único dentro del salón.';

create trigger clients_set_updated_at
  before update on public.clients
  for each row execute function app.set_updated_at();

-- ---------------------------------------------------------------------------
-- Citas
-- ---------------------------------------------------------------------------
create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references public.salons (id) on delete cascade,
  client_id uuid not null,
  status public.appointment_status not null default 'confirmed',
  source public.appointment_source not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  -- Cuándo aceptó la persona la información de privacidad en la reserva online (RF-33).
  privacy_accepted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint appointments_time_order check (ends_at > starts_at),
  constraint appointments_online_privacy check (source <> 'online' or privacy_accepted_at is not null),
  constraint appointments_client_fkey
    foreign key (client_id, salon_id) references public.clients (id, salon_id) on delete cascade,
  constraint appointments_id_salon_key unique (id, salon_id)
);

comment on table public.appointments is 'Citas del salón (RF-20, RF-23). El tiempo ocupado está en appointment_segments.';

create index appointments_salon_starts_idx on public.appointments (salon_id, starts_at);
create index appointments_client_idx on public.appointments (client_id);

create trigger appointments_set_updated_at
  before update on public.appointments
  for each row execute function app.set_updated_at();

-- ---------------------------------------------------------------------------
-- Servicios de cada cita, en orden
-- ---------------------------------------------------------------------------
create table public.appointment_items (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null,
  salon_id uuid not null,
  position smallint not null default 1
    constraint appointment_items_position_range check (position between 1 and 10),
  -- Si el servicio se borra algún día, la cita conserva su nombre y su duración.
  service_id uuid,
  staff_id uuid not null,
  service_name text not null
    constraint appointment_items_name_length check (char_length(service_name) between 1 and 80),
  duration_minutes integer not null
    constraint appointment_items_duration_range check (duration_minutes between 5 and 720),
  constraint appointment_items_appointment_fkey
    foreign key (appointment_id, salon_id) references public.appointments (id, salon_id) on delete cascade,
  constraint appointment_items_service_fkey
    foreign key (service_id, salon_id) references public.services (id, salon_id)
    on delete set null (service_id),
  constraint appointment_items_staff_fkey
    foreign key (staff_id, salon_id) references public.staff (id, salon_id),
  constraint appointment_items_position_key unique (appointment_id, position)
);

comment on table public.appointment_items is 'Servicios de una cita en orden (RF-15 más adelante; de momento uno).';

create index appointment_items_salon_idx on public.appointment_items (salon_id);
create index appointment_items_service_idx on public.appointment_items (service_id);
create index appointment_items_staff_idx on public.appointment_items (staff_id);

-- ---------------------------------------------------------------------------
-- Tramos de tiempo ocupados por cada profesional
-- ---------------------------------------------------------------------------
create table public.appointment_segments (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null,
  salon_id uuid not null,
  staff_id uuid not null,
  during tstzrange not null
    constraint appointment_segments_during_valid check (
      not isempty(during) and lower_inc(during) and not upper_inc(during)
      and not lower_inf(during) and not upper_inf(during)
    ),
  kind public.service_phase_kind not null default 'active',
  -- false al cancelar: libera el hueco al instante sin borrar el historial.
  is_blocking boolean not null default true,
  constraint appointment_segments_appointment_fkey
    foreign key (appointment_id, salon_id) references public.appointments (id, salon_id) on delete cascade,
  constraint appointment_segments_staff_fkey
    foreign key (staff_id, salon_id) references public.staff (id, salon_id),
  -- Anti-solape (RF-22, RF-37): dos tramos activos del mismo profesional no se cruzan.
  -- Si dos personas reservan el mismo hueco a la vez, Postgres rechaza la segunda.
  constraint appointment_segments_no_overlap
    exclude using gist (staff_id with =, during with &&)
    where (kind = 'active' and is_blocking)
);

comment on table public.appointment_segments is 'Tramos de tiempo de cada cita por profesional; la exclusión impide solapes (RF-22).';

create index appointment_segments_appointment_idx on public.appointment_segments (appointment_id);
create index appointment_segments_salon_idx on public.appointment_segments (salon_id);

-- Al cancelar una cita, sus tramos dejan de bloquear.
create function app.release_cancelled_segments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    update public.appointment_segments set is_blocking = false where appointment_id = new.id;
  end if;
  return new;
end;
$$;

revoke all on function app.release_cancelled_segments() from public;

create trigger appointments_release_cancelled
  after update of status on public.appointments
  for each row execute function app.release_cancelled_segments();

-- ---------------------------------------------------------------------------
-- RLS: los miembros del salón ven sus clientes y citas. Nadie escribe directamente:
-- de momento las citas solo entran por public.book_appointment (servidor). Crear,
-- cambiar o cancelar desde el panel llegará con la agenda (iteración 4).
-- ---------------------------------------------------------------------------
alter table public.clients enable row level security;
alter table public.appointments enable row level security;
alter table public.appointment_items enable row level security;
alter table public.appointment_segments enable row level security;

revoke all on table public.clients from anon, authenticated;
revoke all on table public.appointments from anon, authenticated;
revoke all on table public.appointment_items from anon, authenticated;
revoke all on table public.appointment_segments from anon, authenticated;

grant select on table public.clients to authenticated;
grant select on table public.appointments to authenticated;
grant select on table public.appointment_items to authenticated;
grant select on table public.appointment_segments to authenticated;

create policy clients_select_members on public.clients
  for select to authenticated
  using (app.has_role(salon_id));

create policy appointments_select_members on public.appointments
  for select to authenticated
  using (app.has_role(salon_id));

create policy appointment_items_select_members on public.appointment_items
  for select to authenticated
  using (app.has_role(salon_id));

create policy appointment_segments_select_members on public.appointment_segments
  for select to authenticated
  using (app.has_role(salon_id));

-- ---------------------------------------------------------------------------
-- public.book_appointment: la reserva pública
-- ---------------------------------------------------------------------------
-- La llama solo el servidor (Server Action con la clave service_role), después de validar
-- con Zod, comprobar el antibots y el límite de tasa, y recalcular los huecos con
-- packages/core. Aquí se vuelve a comprobar lo que no puede fallar y la restricción de
-- exclusión garantiza que nadie más haya cogido el hueco.
--
-- p_staff_ids: profesionales que pueden atender, por orden de preferencia. Con "me da
-- igual" llegan todos los que tienen el hueco libre y se prueba uno tras otro.
-- Si ninguno queda libre, lanza 23P01 'slot taken'.
create function public.book_appointment(
  p_salon_id uuid,
  p_service_id uuid,
  p_staff_ids uuid[],
  p_starts_at timestamptz,
  p_client_name text,
  p_client_phone text,
  p_client_email text,
  p_locale text default 'es'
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
  v_base_minutes integer;
  v_client uuid;
  v_staff uuid;
  v_extra integer;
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
  where s.id = p_service_id and s.salon_id = p_salon_id and s.active and s.online_bookable;
  if not found then
    raise exception 'service not bookable' using errcode = 'P0002';
  end if;

  select pg_catalog.sum(p.duration_minutes)::integer into v_base_minutes
  from public.service_phases p
  where p.service_id = v_service.id;
  if v_base_minutes is null then
    raise exception 'service without phases' using errcode = 'P0002';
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
    select ss.extra_minutes into v_extra
    from public.staff_services ss
    join public.staff st on st.id = ss.staff_id
    where ss.staff_id = v_staff and ss.service_id = v_service.id
      and ss.salon_id = p_salon_id and st.active;
    continue when not found;

    -- Ocupado entero: todas las fases + los minutos del profesional + la limpieza.
    v_minutes := v_base_minutes + v_extra + v_service.buffer_minutes;
    v_ends := p_starts_at + pg_catalog.make_interval(mins => v_minutes);

    begin
      insert into public.appointments (salon_id, client_id, status, source, starts_at, ends_at, privacy_accepted_at)
      values (p_salon_id, v_client, 'confirmed', 'online', p_starts_at, v_ends, pg_catalog.now())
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

comment on function public.book_appointment(uuid, uuid, uuid[], timestamptz, text, text, text, text) is
  'Reserva pública (RF-31, RF-33, RF-37). Solo la ejecuta el servidor con service_role.';

revoke all on function public.book_appointment(uuid, uuid, uuid[], timestamptz, text, text, text, text) from public, anon, authenticated;
grant execute on function public.book_appointment(uuid, uuid, uuid[], timestamptz, text, text, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- Límite de tasa (RNF-22), sin servicios externos
-- ---------------------------------------------------------------------------
-- Ventana fija: cuenta intentos por clave y ventana. La clave nunca lleva datos personales
-- en claro: el servidor envía un hash HMAC de la IP (o el id del salón).
create table app.rate_limit_hits (
  key text not null
    constraint rate_limit_hits_key_length check (char_length(key) between 1 and 200),
  window_start timestamptz not null,
  hits integer not null default 1,
  primary key (key, window_start)
);

comment on table app.rate_limit_hits is 'Contadores del límite de tasa (RNF-22). Se borran solos al pasar la ventana.';

alter table app.rate_limit_hits enable row level security;
revoke all on table app.rate_limit_hits from public, anon, authenticated;

create index rate_limit_hits_window_idx on app.rate_limit_hits (window_start);

-- Devuelve true si el intento entra dentro del límite. Cuenta el intento siempre.
create function public.hit_rate_limit(p_key text, p_limit integer, p_window_seconds integer)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_window timestamptz;
  v_hits integer;
begin
  if p_limit < 1 or p_window_seconds not between 1 and 86400 then
    raise exception 'invalid rate limit' using errcode = '22023';
  end if;

  v_window := pg_catalog.to_timestamp(
    pg_catalog.floor(extract(epoch from pg_catalog.now()) / p_window_seconds) * p_window_seconds
  );

  insert into app.rate_limit_hits as r (key, window_start, hits)
  values (p_key, v_window, 1)
  on conflict (key, window_start) do update set hits = r.hits + 1
  returning r.hits into v_hits;

  -- Limpieza: las ventanas de más de un día ya no sirven para nada.
  delete from app.rate_limit_hits where window_start < pg_catalog.now() - interval '1 day';

  return v_hits <= p_limit;
end;
$$;

comment on function public.hit_rate_limit(text, integer, integer) is
  'Límite de tasa por ventana fija (RNF-22). Solo la ejecuta el servidor con service_role.';

revoke all on function public.hit_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.hit_rate_limit(text, integer, integer) to service_role;
