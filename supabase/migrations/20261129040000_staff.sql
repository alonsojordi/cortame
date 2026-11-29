-- Iteración 1: profesionales del salón y qué servicios hace cada uno (RF-11).
-- Cada profesional puede tardar unos minutos más o menos en un servicio: se suma o resta
-- al tiempo activo (contigo); la exposición no cambia.
-- Requisitos: RF-11, RNF-10, RNF-11, RNF-01.
-- La foto (opcional en RF-11) y el color de agenda llegarán con Storage y la agenda.

-- ---------------------------------------------------------------------------
-- Profesionales
-- ---------------------------------------------------------------------------
create table public.staff (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references public.salons (id) on delete cascade,
  name text not null
    constraint staff_name_length check (char_length(name) between 1 and 60),
  -- Cuenta enlazada (RF-06, invitaciones). null = profesional sin acceso a la app.
  user_id uuid references auth.users (id) on delete set null,
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint staff_id_salon_key unique (id, salon_id),
  constraint staff_user_per_salon_key unique (salon_id, user_id)
);

comment on table public.staff is 'Profesionales del salón (RF-11).';

create index staff_salon_id_idx on public.staff (salon_id, sort_order);

create trigger staff_set_updated_at
  before update on public.staff
  for each row execute function app.set_updated_at();

-- ---------------------------------------------------------------------------
-- Servicios que hace cada profesional
-- ---------------------------------------------------------------------------
create table public.staff_services (
  staff_id uuid not null,
  service_id uuid not null,
  salon_id uuid not null,
  -- Minutos de más (positivo) o de menos (negativo) sobre el tiempo activo del servicio.
  extra_minutes integer not null default 0
    constraint staff_services_extra_range check (extra_minutes between -60 and 120 and extra_minutes % 5 = 0),
  primary key (staff_id, service_id),
  -- Las FK compuestas garantizan que profesional y servicio son del mismo salón.
  constraint staff_services_staff_fkey
    foreign key (staff_id, salon_id) references public.staff (id, salon_id) on delete cascade,
  constraint staff_services_service_fkey
    foreign key (service_id, salon_id) references public.services (id, salon_id) on delete cascade
);

comment on table public.staff_services is 'Qué servicios hace cada profesional y su ajuste de duración (RF-11).';

create index staff_services_salon_id_idx on public.staff_services (salon_id);
create index staff_services_service_id_idx on public.staff_services (service_id);

-- ---------------------------------------------------------------------------
-- RLS: los miembros ven; solo el owner con MFA gestiona.
-- ---------------------------------------------------------------------------
alter table public.staff enable row level security;
alter table public.staff_services enable row level security;
revoke all on table public.staff from anon;
revoke all on table public.staff_services from anon;

create policy staff_select_members on public.staff
  for select to authenticated
  using (app.has_role(salon_id));

create policy staff_write_owner on public.staff
  for all to authenticated
  using (app.has_role(salon_id, array['owner']::public.membership_role[]) and app.is_aal2())
  with check (app.has_role(salon_id, array['owner']::public.membership_role[]) and app.is_aal2());

create policy staff_services_select_members on public.staff_services
  for select to authenticated
  using (app.has_role(salon_id));

create policy staff_services_write_owner on public.staff_services
  for all to authenticated
  using (app.has_role(salon_id, array['owner']::public.membership_role[]) and app.is_aal2())
  with check (app.has_role(salon_id, array['owner']::public.membership_role[]) and app.is_aal2());

-- ---------------------------------------------------------------------------
-- Máximo de profesionales por salón
-- ---------------------------------------------------------------------------
-- Cortame es para salones de 1-5 personas; el margen evita abusos sin limitar a nadie real.
create function app.max_staff_per_salon()
returns integer
language sql
immutable
set search_path = ''
as $$ select 30 $$;

revoke all on function app.max_staff_per_salon() from public;
grant execute on function app.max_staff_per_salon() to authenticated;

-- ---------------------------------------------------------------------------
-- public.save_staff: crea o actualiza un profesional y sus servicios a la vez
-- ---------------------------------------------------------------------------
-- security invoker: se aplican las políticas RLS de quien llama (owner + aal2).
-- p_services: [{"service_id": uuid, "extra_minutes": int}, ...]
create function public.save_staff(
  p_salon_id uuid,
  p_name text,
  p_active boolean,
  p_services jsonb,
  p_staff_id uuid default null
)
returns uuid
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_staff uuid;
begin
  if pg_catalog.jsonb_typeof(p_services) is distinct from 'array' then
    raise exception 'services must be an array' using errcode = '22023';
  end if;

  if p_staff_id is null then
    -- Serializa las altas del mismo salón para que el límite no se salte en paralelo.
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_salon_id::text, 1));
    if (select pg_catalog.count(*) from public.staff s where s.salon_id = p_salon_id)
        >= app.max_staff_per_salon() then
      raise exception 'staff limit reached' using errcode = 'P0001', hint = 'staff_limit';
    end if;

    insert into public.staff (salon_id, name, active)
    values (p_salon_id, p_name, p_active)
    returning id into v_staff;
  else
    update public.staff
    set name = p_name, active = p_active
    where id = p_staff_id and salon_id = p_salon_id
    returning id into v_staff;

    -- Con RLS, un profesional de otro salón simplemente no se encuentra.
    if v_staff is null then
      raise exception 'staff not found' using errcode = 'P0002';
    end if;

    delete from public.staff_services where staff_id = v_staff;
  end if;

  -- Un servicio de otro salón falla por la FK compuesta (23503).
  insert into public.staff_services (staff_id, service_id, salon_id, extra_minutes)
  select v_staff, (e ->> 'service_id')::uuid, p_salon_id,
         coalesce((e ->> 'extra_minutes')::integer, 0)
  from pg_catalog.jsonb_array_elements(p_services) as t(e);

  return v_staff;
end;
$$;

comment on function public.save_staff(uuid, text, boolean, jsonb, uuid) is
  'Crea o actualiza un profesional y sustituye sus servicios en una transacción (RF-11). Aplica RLS de quien llama.';

revoke all on function public.save_staff(uuid, text, boolean, jsonb, uuid) from public;
revoke all on function public.save_staff(uuid, text, boolean, jsonb, uuid) from anon;
grant execute on function public.save_staff(uuid, text, boolean, jsonb, uuid) to authenticated;
