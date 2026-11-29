-- Iteración 1: horario semanal del salón y días de cierre (RF-05).
-- Requisitos: RF-05, RNF-10, RNF-11, RNF-01 (ADR 0007). Fechas y horas: ADR 0008.
--
-- Tres tipos de dato, como en packages/core/src/time.ts:
-- - working_hours guarda horas del día sin fecha (time), en la hora local del salón;
-- - salon_closures guarda días del calendario del salón (date);
-- - los instantes (timestamptz) llegarán con las ausencias (RF-12) y las citas.

create extension if not exists btree_gist with schema extensions;

-- Rango de horas del día, para impedir tramos solapados con una restricción de exclusión.
create type app.time_range as range (subtype = time);
grant usage on type app.time_range to authenticated;

-- ---------------------------------------------------------------------------
-- Horario semanal
-- ---------------------------------------------------------------------------
create table public.working_hours (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references public.salons (id) on delete cascade,
  -- null = horario del salón. Con valor = horario propio de ese profesional (RF-12).
  staff_id uuid,
  -- ISO 8601, como Temporal: 1 = lunes … 7 = domingo.
  weekday smallint not null
    constraint working_hours_weekday check (weekday between 1 and 7),
  starts_at time not null,
  ends_at time not null,
  created_at timestamptz not null default now(),
  constraint working_hours_order check (starts_at < ends_at),
  -- Horas en punto de minuto, de 5 en 5 (la interfaz ofrece 15 en 15).
  constraint working_hours_step check (
    extract(second from starts_at) = 0 and extract(second from ends_at) = 0
    and extract(minute from starts_at)::int % 5 = 0 and extract(minute from ends_at)::int % 5 = 0
  ),
  constraint working_hours_staff_fkey
    foreign key (staff_id, salon_id) references public.staff (id, salon_id) on delete cascade,
  -- Los tramos de un mismo día no se solapan (pueden tocarse: 9:00-14:00 y 14:00-20:00).
  constraint working_hours_salon_no_overlap
    exclude using gist (salon_id with =, weekday with =, app.time_range(starts_at, ends_at) with &&)
    where (staff_id is null),
  constraint working_hours_staff_no_overlap
    exclude using gist (staff_id with =, weekday with =, app.time_range(starts_at, ends_at) with &&)
    where (staff_id is not null)
);

comment on table public.working_hours is
  'Horario semanal en hora local del salón: del salón (staff_id null) o de un profesional (RF-05, RF-12).';

create index working_hours_salon_id_idx on public.working_hours (salon_id, weekday);
create index working_hours_staff_id_idx on public.working_hours (staff_id) where staff_id is not null;

-- ---------------------------------------------------------------------------
-- Días de cierre del salón (festivos, vacaciones)
-- ---------------------------------------------------------------------------
create table public.salon_closures (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references public.salons (id) on delete cascade,
  -- Días del calendario del salón, ambos incluidos.
  starts_on date not null,
  ends_on date not null,
  name text
    constraint salon_closures_name_length check (name is null or char_length(name) between 1 and 60),
  created_at timestamptz not null default now(),
  constraint salon_closures_order check (starts_on <= ends_on),
  constraint salon_closures_max_length check (ends_on - starts_on < 366)
);

comment on table public.salon_closures is 'Festivos y cierres del salón, en días de su calendario (RF-05).';

create index salon_closures_salon_id_idx on public.salon_closures (salon_id, ends_on);

-- ---------------------------------------------------------------------------
-- RLS: los miembros ven; solo el owner (con MFA si la tiene activada) gestiona.
-- ---------------------------------------------------------------------------
alter table public.working_hours enable row level security;
alter table public.salon_closures enable row level security;
revoke all on table public.working_hours from anon;
revoke all on table public.salon_closures from anon;

create policy working_hours_select_members on public.working_hours
  for select to authenticated
  using (app.has_role(salon_id));

create policy working_hours_write_owner on public.working_hours
  for all to authenticated
  using (app.has_role(salon_id, array['owner']::public.membership_role[]) and app.owner_mfa_ok())
  with check (app.has_role(salon_id, array['owner']::public.membership_role[]) and app.owner_mfa_ok());

create policy salon_closures_select_members on public.salon_closures
  for select to authenticated
  using (app.has_role(salon_id));

create policy salon_closures_write_owner on public.salon_closures
  for all to authenticated
  using (app.has_role(salon_id, array['owner']::public.membership_role[]) and app.owner_mfa_ok())
  with check (app.has_role(salon_id, array['owner']::public.membership_role[]) and app.owner_mfa_ok());

-- Máximo de días de cierre guardados por salón: evita abusos sin limitar a nadie real.
create function app.max_closures_per_salon()
returns integer
language sql
immutable
set search_path = ''
as $$ select 200 $$;

revoke all on function app.max_closures_per_salon() from public;
grant execute on function app.max_closures_per_salon() to authenticated;

create function app.check_closure_limit()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.salon_id::text, 2));
  if (select pg_catalog.count(*) from public.salon_closures c where c.salon_id = new.salon_id)
      >= app.max_closures_per_salon() then
    raise exception 'closure limit reached' using errcode = 'P0001', hint = 'closure_limit';
  end if;
  return new;
end;
$$;

revoke all on function app.check_closure_limit() from public;

create trigger salon_closures_limit
  before insert on public.salon_closures
  for each row execute function app.check_closure_limit();

-- ---------------------------------------------------------------------------
-- Horario por defecto: de lunes a sábado, de 9:30 a 20:00 (01-producto.md §3, sencillez)
-- ---------------------------------------------------------------------------
create function app.insert_default_salon_hours()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into public.working_hours (salon_id, weekday, starts_at, ends_at)
  select new.id, d, time '09:30', time '20:00'
  from pg_catalog.generate_series(1, 6) as d;
  return new;
end;
$$;

revoke all on function app.insert_default_salon_hours() from public;

create trigger salons_default_hours
  after insert on public.salons
  for each row execute function app.insert_default_salon_hours();

-- Los salones que ya existen reciben el mismo horario.
insert into public.working_hours (salon_id, weekday, starts_at, ends_at)
select s.id, d, time '09:30', time '20:00'
from public.salons s
cross join pg_catalog.generate_series(1, 6) as d
where not exists (
  select 1 from public.working_hours w where w.salon_id = s.id and w.staff_id is null
);

-- ---------------------------------------------------------------------------
-- public.save_salon_hours: sustituye el horario semanal del salón de una vez
-- ---------------------------------------------------------------------------
-- security invoker: se aplican las políticas RLS de quien llama (owner con MFA).
-- p_hours: [{"weekday": 1, "starts_at": "09:30", "ends_at": "14:00"}, ...]
-- Un día sin tramos = cerrado. Como máximo dos tramos por día.
create function public.save_salon_hours(p_salon_id uuid, p_hours jsonb)
returns void
language plpgsql
volatile
security invoker
set search_path = ''
as $$
begin
  if pg_catalog.jsonb_typeof(p_hours) is distinct from 'array' then
    raise exception 'hours must be an array' using errcode = '22023';
  end if;

  if exists (
    select 1
    from pg_catalog.jsonb_array_elements(p_hours) as t(e)
    group by e ->> 'weekday'
    having pg_catalog.count(*) > 2
  ) then
    raise exception 'too many ranges per day' using errcode = '22023';
  end if;

  -- La RLS haría que el delete no borrase nada en silencio: se comprueba antes, para que
  -- quien no puede cambiar el horario reciba un error y no un "guardado" falso.
  if not (app.has_role(p_salon_id, array['owner']::public.membership_role[]) and app.owner_mfa_ok()) then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  delete from public.working_hours where salon_id = p_salon_id and staff_id is null;

  insert into public.working_hours (salon_id, weekday, starts_at, ends_at)
  select p_salon_id, (e ->> 'weekday')::smallint, (e ->> 'starts_at')::time, (e ->> 'ends_at')::time
  from pg_catalog.jsonb_array_elements(p_hours) as t(e);
end;
$$;

comment on function public.save_salon_hours(uuid, jsonb) is
  'Sustituye el horario semanal del salón en una transacción (RF-05). Aplica la RLS de quien llama.';

revoke all on function public.save_salon_hours(uuid, jsonb) from public;
revoke all on function public.save_salon_hours(uuid, jsonb) from anon;
grant execute on function public.save_salon_hours(uuid, jsonb) to authenticated;
