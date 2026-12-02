-- Iteración 2 (prompt 11, parte B): citas recurrentes para clientes habituales.
-- Requisitos: RF-29, RF-22, RF-21.
--
-- El salón crea una serie («cada N semanas, hasta tal fecha o N veces») para un cliente.
-- La web calcula las fechas con la zona horaria del salón (así la hora local no se mueve
-- con el cambio de hora) y esta función crea cada cita con `create_manual_appointment`, es
-- decir, con la misma restricción de exclusión que cualquier cita: las que chocan NO se
-- fuerzan, se devuelven para que el salón elija otra hora. Ver ADR 0026.

create table public.appointment_series (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references public.salons (id) on delete cascade,
  client_id uuid not null,
  service_id uuid references public.services (id) on delete set null,
  staff_id uuid references public.staff (id) on delete set null,
  every_weeks smallint not null,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default pg_catalog.now(),
  constraint appointment_series_every_weeks check (every_weeks between 1 and 12),
  constraint appointment_series_id_salon_key unique (id, salon_id),
  constraint appointment_series_client_fk
    foreign key (client_id, salon_id) references public.clients (id, salon_id) on delete cascade
);

comment on table public.appointment_series is
  'Serie de citas repetidas cada N semanas para un cliente habitual (RF-29). Se crea solo con create_appointment_series.';

alter table public.appointment_series enable row level security;
revoke all on table public.appointment_series from anon, authenticated;
grant select on table public.appointment_series to authenticated;

create policy appointment_series_select_members on public.appointment_series
  for select to authenticated
  using (app.has_role(salon_id));

alter table public.appointments
  add column series_id uuid,
  add constraint appointments_series_fk
    foreign key (series_id, salon_id) references public.appointment_series (id, salon_id)
    on delete set null (series_id);

create index appointments_series_idx on public.appointments (series_id) where series_id is not null;

-- ---------------------------------------------------------------------------
-- Crear la serie
-- ---------------------------------------------------------------------------
-- p_starts_at son las fechas ya calculadas (entre 1 y 52). Devuelve una fila por fecha:
-- con appointment_id si se creó y sin él si chocó con otra cita (el salón elige otra hora).
create function public.create_appointment_series(
  p_salon_id uuid,
  p_service_id uuid,
  p_staff_id uuid,
  p_starts_at timestamptz[],
  p_every_weeks smallint,
  p_client_name text,
  p_client_phone text default null,
  p_client_email text default null
)
returns table (series_id uuid, starts_at timestamptz, appointment_id uuid)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_series uuid;
  v_start timestamptz;
  v_appointment uuid;
  v_client uuid;
  v_starts timestamptz[] := '{}';
  v_ids uuid[] := '{}';
begin
  if p_starts_at is null or pg_catalog.cardinality(p_starts_at) not between 1 and 52 then
    raise exception 'between 1 and 52 appointments' using errcode = '22023';
  end if;
  if p_every_weeks is null or p_every_weeks not between 1 and 12 then
    raise exception 'invalid interval' using errcode = '22023';
  end if;
  if not app.can_manage_agenda(p_salon_id, p_staff_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  for v_start in select d from pg_catalog.unnest(p_starts_at) as d order by d loop
    begin
      v_appointment := public.create_manual_appointment(
        p_salon_id, p_service_id, p_staff_id, v_start, p_client_name, p_client_phone, p_client_email, false
      );
      if v_series is null then
        select a.client_id into v_client from public.appointments a where a.id = v_appointment;
        insert into public.appointment_series (salon_id, client_id, service_id, staff_id, every_weeks)
        values (p_salon_id, v_client, p_service_id, p_staff_id, p_every_weeks)
        returning id into v_series;
      end if;
      update public.appointments set series_id = v_series where id = v_appointment;
      v_starts := v_starts || v_start;
      v_ids := v_ids || v_appointment;
    exception
      -- Choca con otra cita: no se fuerza, se devuelve para elegir otra hora.
      when exclusion_violation or sqlstate '23P01' then
        v_starts := v_starts || v_start;
        v_ids := v_ids || null::uuid;
    end;
  end loop;

  return query
    select v_series, t.s, t.i
    from rows from (pg_catalog.unnest(v_starts), pg_catalog.unnest(v_ids)) as t(s, i)
    order by t.s;
end;
$$;

comment on function public.create_appointment_series(uuid, uuid, uuid, timestamptz[], smallint, text, text, text) is
  'Crea una serie de citas desde la agenda (RF-29). Las que chocan se devuelven sin cita, no se fuerzan.';

revoke all on function public.create_appointment_series(uuid, uuid, uuid, timestamptz[], smallint, text, text, text) from public, anon;
grant execute on function public.create_appointment_series(uuid, uuid, uuid, timestamptz[], smallint, text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Cancelar la serie entera (las citas futuras); las pasadas se quedan como están
-- ---------------------------------------------------------------------------
-- Devuelve las citas canceladas para que la web avise a cada cliente. El permiso lo
-- comprueba `cancel_appointment` cita a cita.
create function public.cancel_appointment_series(p_series_id uuid)
returns table (appointment_id uuid)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_id uuid;
  v_salon uuid;
  v_staff uuid;
begin
  select s.salon_id, s.staff_id into v_salon, v_staff
  from public.appointment_series s where s.id = p_series_id;
  -- Una serie inexistente o ajena falla igual: no se distingue si el id existe.
  if v_salon is null or not app.can_manage_agenda(v_salon, v_staff) then
    raise exception 'sin permiso' using errcode = '42501';
  end if;
  for v_id in
    select a.id from public.appointments a
    where a.series_id = p_series_id
      and a.status in ('confirmed', 'pending')
      and a.starts_at > pg_catalog.now()
    order by a.starts_at
  loop
    perform public.cancel_appointment(v_id);
    appointment_id := v_id;
    return next;
  end loop;
end;
$$;

comment on function public.cancel_appointment_series(uuid) is
  'Cancela las citas futuras de una serie (RF-29). Cada cancelación comprueba el permiso.';

revoke all on function public.cancel_appointment_series(uuid) from public, anon;
grant execute on function public.cancel_appointment_series(uuid) to authenticated;
