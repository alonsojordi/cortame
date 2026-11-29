-- Iteración 1: horario de cada profesional, descansos y ausencias (RF-12).
-- Requisitos: RF-12, RNF-10, RNF-11, RNF-01 (ADR 0007). Fechas y horas: ADR 0008.
--
-- - Por defecto, cada profesional trabaja con el horario del salón (custom_hours = false).
--   Con custom_hours = true, su horario son sus filas de working_hours (staff_id con valor).
-- - Los descansos fijos (la comida) son el hueco entre los dos tramos de un día.
-- - Las ausencias y bloqueos puntuales van en time_off, como instantes UTC (tstzrange).

alter table public.staff
  add column custom_hours boolean not null default false;

comment on column public.staff.custom_hours is
  'false = trabaja con el horario del salón; true = su horario propio en working_hours (RF-12).';

-- ---------------------------------------------------------------------------
-- Ausencias y bloqueos
-- ---------------------------------------------------------------------------
create table public.time_off (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null,
  staff_id uuid not null,
  -- Tramo real en UTC, con el fin excluido: [inicio, fin).
  during tstzrange not null,
  -- true = días enteros en el calendario del salón (para mostrarlo como "todo el día").
  all_day boolean not null default false,
  created_at timestamptz not null default now(),
  constraint time_off_staff_fkey
    foreign key (staff_id, salon_id) references public.staff (id, salon_id) on delete cascade,
  constraint time_off_bounds check (
    not isempty(during)
    and lower_inc(during) and not upper_inc(during)
    and not lower_inf(during) and not upper_inf(during)
  ),
  -- Como mucho un año y un día (366 días más el posible cambio de hora).
  constraint time_off_max_length check (upper(during) - lower(during) <= interval '367 days')
);

comment on table public.time_off is 'Ausencias y bloqueos de cada profesional, en UTC (RF-12).';

create index time_off_staff_idx on public.time_off using gist (staff_id, during);
create index time_off_salon_id_idx on public.time_off (salon_id);

alter table public.time_off enable row level security;
revoke all on table public.time_off from anon;

create policy time_off_select_members on public.time_off
  for select to authenticated
  using (app.has_role(salon_id));

create policy time_off_write_owner on public.time_off
  for all to authenticated
  using (app.has_role(salon_id, array['owner']::public.membership_role[]) and app.owner_mfa_ok())
  with check (app.has_role(salon_id, array['owner']::public.membership_role[]) and app.owner_mfa_ok());

-- Máximo de ausencias guardadas por salón: evita abusos sin limitar a nadie real.
create function app.max_time_off_per_salon()
returns integer
language sql
immutable
set search_path = ''
as $$ select 1000 $$;

revoke all on function app.max_time_off_per_salon() from public;
grant execute on function app.max_time_off_per_salon() to authenticated;

create function app.check_time_off_limit()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.salon_id::text, 3));
  if (select pg_catalog.count(*) from public.time_off t where t.salon_id = new.salon_id)
      >= app.max_time_off_per_salon() then
    raise exception 'time off limit reached' using errcode = 'P0001', hint = 'time_off_limit';
  end if;
  return new;
end;
$$;

revoke all on function app.check_time_off_limit() from public;

create trigger time_off_limit
  before insert on public.time_off
  for each row execute function app.check_time_off_limit();

-- ---------------------------------------------------------------------------
-- public.save_staff_hours: horario del salón o propio, y sus tramos, de una vez
-- ---------------------------------------------------------------------------
-- security invoker: se aplican las políticas RLS de quien llama (owner con MFA).
-- p_hours: como en save_salon_hours. Con p_custom = false se ignora y se borran los tramos.
create function public.save_staff_hours(
  p_salon_id uuid,
  p_staff_id uuid,
  p_custom boolean,
  p_hours jsonb
)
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

  -- Sin esto, la RLS haría que no cambiase nada en silencio.
  if not (app.has_role(p_salon_id, array['owner']::public.membership_role[]) and app.owner_mfa_ok()) then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  if exists (
    select 1
    from pg_catalog.jsonb_array_elements(p_hours) as t(e)
    group by e ->> 'weekday'
    having pg_catalog.count(*) > 2
  ) then
    raise exception 'too many ranges per day' using errcode = '22023';
  end if;

  update public.staff
  set custom_hours = p_custom
  where id = p_staff_id and salon_id = p_salon_id;
  if not found then
    raise exception 'staff not found' using errcode = 'P0002';
  end if;

  delete from public.working_hours where staff_id = p_staff_id;

  if p_custom then
    insert into public.working_hours (salon_id, staff_id, weekday, starts_at, ends_at)
    select p_salon_id, p_staff_id, (e ->> 'weekday')::smallint,
           (e ->> 'starts_at')::time, (e ->> 'ends_at')::time
    from pg_catalog.jsonb_array_elements(p_hours) as t(e);
  end if;
end;
$$;

comment on function public.save_staff_hours(uuid, uuid, boolean, jsonb) is
  'Elige el horario del salón o uno propio para un profesional y guarda sus tramos (RF-12). Aplica la RLS de quien llama.';

revoke all on function public.save_staff_hours(uuid, uuid, boolean, jsonb) from public;
revoke all on function public.save_staff_hours(uuid, uuid, boolean, jsonb) from anon;
grant execute on function public.save_staff_hours(uuid, uuid, boolean, jsonb) to authenticated;
