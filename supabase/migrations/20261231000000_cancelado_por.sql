-- Cancelaciones tardías: solo las del cliente (RF-72, ADR 0058). Hasta ahora, si el salón cancelaba
-- una cita con menos de 24 horas, también contaba como «cancelación tardía». Se guarda quién
-- cancela (`cancelled_by`) y el informe deja fuera las del salón.
--
-- Quién cancela sale del rol de la petición: el cliente cancela desde su enlace de gestión, que
-- ejecuta el servidor con service_role (RF-35); el salón cancela desde la agenda con su sesión
-- (authenticated). Cualquier otro caso (datos de demo, importaciones, tareas) queda en null y el
-- informe lo cuenta como hasta ahora.

alter table public.appointments
  add column cancelled_by text
    constraint appointments_cancelled_by_known check (cancelled_by in ('client', 'salon'));

comment on column public.appointments.cancelled_by is
  'Quién canceló la cita: client (desde su enlace) o salon (desde la agenda). null si no consta (RF-72).';

create function app.set_cancelled_by()
returns trigger
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_role text;
begin
  if new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    v_role := coalesce(nullif(pg_catalog.current_setting('request.jwt.claims', true), ''), '{}')::jsonb ->> 'role';
    new.cancelled_by := case v_role
      when 'service_role' then 'client'
      when 'authenticated' then 'salon'
      else new.cancelled_by
    end;
  end if;
  return new;
end;
$$;

revoke all on function app.set_cancelled_by() from public;

create trigger appointments_set_cancelled_by
  before update of status on public.appointments
  for each row execute function app.set_cancelled_by();

create or replace function public.salon_report(
  p_salon_id uuid,
  p_from date,
  p_to date,
  p_absent_weeks integer default 8
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_tz text;
  v_period tstzrange;
  v_occupancy jsonb;
  v_absences jsonb;
  v_services jsonb;
  v_clients jsonb;
  v_base integer;
  v_no_show integer;
  v_late integer;
begin
  if not (app.has_role(p_salon_id, array['owner']::public.membership_role[]) and app.owner_mfa_ok()) then
    raise exception 'sin permiso' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 400 then
    raise exception 'periodo no válido' using errcode = '22023';
  end if;
  if p_absent_weeks is null or p_absent_weeks not between 1 and 52 then
    raise exception 'semanas no válidas' using errcode = '22023';
  end if;

  select s.time_zone into v_tz from public.salons s where s.id = p_salon_id;
  if v_tz is null then
    raise exception 'sin permiso' using errcode = '42501';
  end if;
  v_period := tstzrange(
    p_from::timestamp at time zone v_tz,
    (p_to + 1)::timestamp at time zone v_tz
  );

  -- 1. Ocupación por profesional
  select coalesce(jsonb_agg(o order by o.sort_order, o.name), '[]'::jsonb) into v_occupancy
  from (
    select
      s.id as staff_id,
      s.name,
      s.sort_order,
      coalesce((
        select pg_catalog.round(sum(extract(epoch from upper(g.part) - lower(g.part)) / 60))::integer
        from (
          select pg_catalog.unnest(
            tstzmultirange(day.r) - coalesce(
              (select pg_catalog.range_agg(t.during) from public.time_off t
               where t.staff_id = s.id and t.during && day.r),
              '{}'::tstzmultirange
            )
          ) as part
          from (
            select tstzrange(
              ((p_from + i)::timestamp + w.starts_at) at time zone v_tz,
              ((p_from + i)::timestamp + w.ends_at) at time zone v_tz
            ) as r
            from pg_catalog.generate_series(0, p_to - p_from) as i
            join public.working_hours w
              on w.salon_id = p_salon_id
             and w.weekday = extract(isodow from p_from + i)
             and ((s.custom_hours and w.staff_id = s.id) or (not s.custom_hours and w.staff_id is null))
            where not exists (
              select 1 from public.salon_closures c
              where c.salon_id = p_salon_id and (p_from + i) between c.starts_on and c.ends_on
            )
          ) day
        ) g
      ), 0) as available_minutes,
      coalesce((
        select pg_catalog.round(sum(extract(epoch from upper(seg.during * v_period) - lower(seg.during * v_period)) / 60))::integer
        from public.appointment_segments seg
        join public.appointments a on a.id = seg.appointment_id and a.salon_id = seg.salon_id
        where seg.salon_id = p_salon_id
          and seg.staff_id = s.id
          and seg.kind = 'active'
          and a.status <> 'cancelled'
          and seg.during && v_period
      ), 0) as booked_minutes
    from public.staff s
    where s.salon_id = p_salon_id and s.active
  ) o;

  -- 2. Ausencias y cancelaciones tardías
  select
    pg_catalog.count(*) filter (where a.status <> 'cancelled' and a.starts_at < pg_catalog.now()
                                  or a.status = 'cancelled' and a.cancelled_at is not null
                                     and a.cancelled_by is distinct from 'salon'
                                     and a.starts_at - a.cancelled_at < interval '24 hours'),
    pg_catalog.count(*) filter (where a.status = 'no_show'),
    pg_catalog.count(*) filter (where a.status = 'cancelled' and a.cancelled_at is not null
                                  and a.cancelled_by is distinct from 'salon'
                                  and a.starts_at - a.cancelled_at < interval '24 hours')
  into v_base, v_no_show, v_late
  from public.appointments a
  where a.salon_id = p_salon_id and a.starts_at <@ v_period;
  v_absences := jsonb_build_object(
    'base', v_base,
    'no_show', v_no_show,
    'late_cancellations', v_late,
    -- Sin citas a las que referirse no hay porcentaje: null, no un cero inventado.
    'percent', case when v_base = 0 then null
                    else pg_catalog.round((v_no_show + v_late) * 100.0 / v_base, 1) end
  );

  -- 3. Servicios más pedidos
  select coalesce(jsonb_agg(r order by r.count desc, r.name), '[]'::jsonb) into v_services
  from (
    select i.service_name as name, pg_catalog.count(distinct a.id)::integer as count
    from public.appointment_items i
    join public.appointments a on a.id = i.appointment_id and a.salon_id = i.salon_id
    where i.salon_id = p_salon_id and a.status <> 'cancelled' and a.starts_at <@ v_period
    group by i.service_name
    order by 2 desc, 1
    limit 5
  ) r;

  -- 4. Clientes que no vuelven
  select coalesce(jsonb_agg(c order by c.last_visit desc), '[]'::jsonb) into v_clients
  from (
    select cl.id as client_id, cl.name, l.last_visit
    from public.clients cl
    cross join lateral (
      select pg_catalog.max(a.starts_at) as last_visit
      from public.appointments a
      where a.client_id = cl.id and a.salon_id = p_salon_id
        and a.status in ('completed', 'confirmed', 'pending')
        and a.starts_at < pg_catalog.now()
    ) l
    where cl.salon_id = p_salon_id
      and cl.anonymized_at is null
      and l.last_visit is not null
      and l.last_visit < pg_catalog.now() - pg_catalog.make_interval(weeks => p_absent_weeks)
      and not exists (
        select 1 from public.appointments f
        where f.client_id = cl.id and f.salon_id = p_salon_id
          and f.status in ('confirmed', 'pending') and f.starts_at >= pg_catalog.now()
      )
    order by l.last_visit desc
    limit 20
  ) c;

  return jsonb_build_object(
    'occupancy', v_occupancy,
    'absences', v_absences,
    'services', v_services,
    'lapsed_clients', v_clients
  );
end;
$$;

comment on function public.salon_report(uuid, date, date, integer) is
  'Informes sencillos del propietario (RF-72): ocupación, ausencias, servicios y clientes que no vuelven.';

revoke all on function public.salon_report(uuid, date, date, integer) from public, anon;
grant execute on function public.salon_report(uuid, date, date, integer) to authenticated;
