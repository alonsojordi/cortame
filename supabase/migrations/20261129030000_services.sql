-- Iteración 1: servicios con fases (RF-10, RF-13, RF-14, RF-16).
-- Un servicio se compone de fases ordenadas: `active` ocupa al profesional;
-- `processing` (exposición) deja al profesional libre para atender otra cita.
-- Requisitos: RF-10, RF-13, RF-14, RF-16, RNF-10, RNF-11, RNF-01.

create type public.service_phase_kind as enum ('active', 'processing');

-- ---------------------------------------------------------------------------
-- Servicios
-- ---------------------------------------------------------------------------
create table public.services (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references public.salons (id) on delete cascade,
  name text not null
    constraint services_name_length check (char_length(name) between 1 and 80),
  category text
    constraint services_category_length check (category is null or char_length(category) between 1 and 40),
  -- Precio en céntimos de euro. null = sin precio publicado ("consultar").
  price_cents integer
    constraint services_price_range check (price_cents is null or price_cents between 0 and 1000000),
  -- true: el precio es "desde" (p. ej. mechas según largo).
  price_from boolean not null default false,
  -- Margen de limpieza o preparación tras el servicio, en minutos (RF-13).
  buffer_minutes integer not null default 0
    constraint services_buffer_range check (buffer_minutes between 0 and 120 and buffer_minutes % 5 = 0),
  -- false: solo visible para el salón, no se reserva online (RF-16).
  online_bookable boolean not null default true,
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint services_price_from_needs_price check (not price_from or price_cents is not null),
  -- Permite que las fases referencien (id, salon_id) y no puedan cambiar de salón.
  constraint services_id_salon_key unique (id, salon_id)
);

comment on table public.services is 'Servicios del salón (RF-10). La duración es la suma de sus fases más buffer_minutes.';

create index services_salon_id_idx on public.services (salon_id, sort_order);

create trigger services_set_updated_at
  before update on public.services
  for each row execute function app.set_updated_at();

-- ---------------------------------------------------------------------------
-- Fases de cada servicio
-- ---------------------------------------------------------------------------
create table public.service_phases (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null,
  -- Copia de services.salon_id para que la RLS no necesite un join; la FK compuesta
  -- garantiza que siempre coincide.
  salon_id uuid not null,
  position smallint not null
    constraint service_phases_position_range check (position between 1 and 10),
  kind public.service_phase_kind not null,
  duration_minutes integer not null
    constraint service_phases_duration_range check (duration_minutes between 5 and 480 and duration_minutes % 5 = 0),
  constraint service_phases_service_fkey
    foreign key (service_id, salon_id) references public.services (id, salon_id) on delete cascade,
  constraint service_phases_position_key unique (service_id, position)
);

comment on table public.service_phases is 'Fases ordenadas de un servicio (RF-14): active ocupa al profesional, processing no.';

create index service_phases_salon_id_idx on public.service_phases (salon_id);

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
-- Cualquier miembro ve los servicios de su salón; solo el owner con MFA (aal2) los
-- gestiona. La página pública de reservas llegará con su propia vista (iteración 3).
alter table public.services enable row level security;
alter table public.service_phases enable row level security;
revoke all on table public.services from anon;
revoke all on table public.service_phases from anon;

create policy services_select_members on public.services
  for select to authenticated
  using (app.has_role(salon_id));

create policy services_write_owner on public.services
  for all to authenticated
  using (app.has_role(salon_id, array['owner']::public.membership_role[]) and app.is_aal2())
  with check (app.has_role(salon_id, array['owner']::public.membership_role[]) and app.is_aal2());

create policy service_phases_select_members on public.service_phases
  for select to authenticated
  using (app.has_role(salon_id));

create policy service_phases_write_owner on public.service_phases
  for all to authenticated
  using (app.has_role(salon_id, array['owner']::public.membership_role[]) and app.is_aal2())
  with check (app.has_role(salon_id, array['owner']::public.membership_role[]) and app.is_aal2());

-- ---------------------------------------------------------------------------
-- public.save_service: crea o actualiza un servicio con todas sus fases a la vez
-- ---------------------------------------------------------------------------
-- security invoker: se aplican las políticas RLS de quien llama (owner + aal2).
-- Reglas de las fases (las mismas que packages/core, serviceSchema):
--   - entre 1 y 10 fases;
--   - la primera y la última son activas (el profesional empieza y termina);
--   - no hay dos exposiciones seguidas.
-- Los opcionales van al final con default null: así los tipos generados los marcan como
-- opcionales y no hace falta forzar null desde TypeScript.
create function public.save_service(
  p_salon_id uuid,
  p_name text,
  p_price_from boolean,
  p_buffer_minutes integer,
  p_online_bookable boolean,
  p_active boolean,
  p_phases jsonb,
  p_service_id uuid default null,
  p_category text default null,
  p_price_cents integer default null
)
returns uuid
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_service uuid;
  v_count integer;
  v_kinds public.service_phase_kind[];
begin
  if pg_catalog.jsonb_typeof(p_phases) is distinct from 'array' then
    raise exception 'phases must be an array' using errcode = '22023';
  end if;

  select pg_catalog.count(*), pg_catalog.array_agg((e ->> 'kind')::public.service_phase_kind order by o)
    into v_count, v_kinds
  from pg_catalog.jsonb_array_elements(p_phases) with ordinality as t(e, o);

  if v_count not between 1 and 10 then
    raise exception 'a service needs between 1 and 10 phases' using errcode = '22023';
  end if;
  if v_kinds[1] <> 'active' or v_kinds[v_count] <> 'active' then
    raise exception 'first and last phases must be active' using errcode = '22023';
  end if;
  if exists (
    select 1 from pg_catalog.generate_subscripts(v_kinds, 1) as i
    where i > 1 and v_kinds[i] = 'processing' and v_kinds[i - 1] = 'processing'
  ) then
    raise exception 'two processing phases in a row' using errcode = '22023';
  end if;

  if p_service_id is null then
    insert into public.services (
      salon_id, name, category, price_cents, price_from, buffer_minutes, online_bookable, active
    )
    values (
      p_salon_id, p_name, p_category, p_price_cents, p_price_from, p_buffer_minutes,
      p_online_bookable, p_active
    )
    returning id into v_service;
  else
    update public.services
    set name = p_name,
        category = p_category,
        price_cents = p_price_cents,
        price_from = p_price_from,
        buffer_minutes = p_buffer_minutes,
        online_bookable = p_online_bookable,
        active = p_active
    where id = p_service_id and salon_id = p_salon_id
    returning id into v_service;

    -- Con RLS, un servicio de otro salón simplemente no se encuentra.
    if v_service is null then
      raise exception 'service not found' using errcode = 'P0002';
    end if;

    delete from public.service_phases where service_id = v_service;
  end if;

  insert into public.service_phases (service_id, salon_id, position, kind, duration_minutes)
  select v_service, p_salon_id, t.o::smallint, (t.e ->> 'kind')::public.service_phase_kind,
         (t.e ->> 'duration_minutes')::integer
  from pg_catalog.jsonb_array_elements(p_phases) with ordinality as t(e, o);

  return v_service;
end;
$$;

comment on function public.save_service(uuid, text, boolean, integer, boolean, boolean, jsonb, uuid, text, integer) is
  'Crea o actualiza un servicio y sustituye sus fases en una transacción (RF-10, RF-14). Aplica RLS de quien llama.';

revoke all on function public.save_service(uuid, text, boolean, integer, boolean, boolean, jsonb, uuid, text, integer) from public;
revoke all on function public.save_service(uuid, text, boolean, integer, boolean, boolean, jsonb, uuid, text, integer) from anon;
grant execute on function public.save_service(uuid, text, boolean, integer, boolean, boolean, jsonb, uuid, text, integer) to authenticated;
