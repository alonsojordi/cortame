-- Historial demo: tres meses de citas pasadas en las primeras peluquerías del listado, y
-- citas hasta final de diciembre en las de Manacor, para que Informes y la agenda no salgan
-- vacíos. Solo en la demo (modo prueba). Todo inventado.
--
-- app.demo_fill_appointments(salón, desde, hasta, ocupación) rellena citas de un salón demo
-- siguiendo su horario, como app.demo_seed_december(), pero con ocupación configurable.
-- El reparto sale de un hash fijo: cada noche, al restablecer, queda igual.
-- app.demo_history_seed() elige los salones y la ocupación y se llama desde app.demo_refresh().

create function app.demo_fill_appointments(
  p_salon uuid, p_from date, p_to date, p_density integer
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_tz text;
  v_day date;
  v_i integer;
  v_dow integer;
  q record;
  v_m integer;
  v_end_m integer;
  v_seed bigint;
  v_service uuid;
  v_client uuid;
  v_locale text;
  v_minutes integer;
  v_start timestamptz;
  v_end timestamptz;
  v_appointment uuid;
  v_status public.appointment_status;
  v_cancel boolean;
begin
  if not app.test_mode() then
    raise exception 'demo only in test mode' using errcode = '42501';
  end if;
  if not app.is_demo_salon(p_salon) then
    raise exception 'not a demo salon' using errcode = '42501';
  end if;

  select s.time_zone into v_tz from public.salons s where s.id = p_salon;

  for v_i in 0..(p_to - p_from) loop
    v_day := p_from + v_i;
    continue when exists (
      select 1 from public.salon_closures c
      where c.salon_id = p_salon and v_day between c.starts_on and c.ends_on
    );
    v_dow := extract(isodow from v_day)::integer;
    for q in
      select st.id as staff_id,
             (extract(hour from h.starts_at)::integer * 60 + extract(minute from h.starts_at)::integer) as from_m,
             (extract(hour from h.ends_at)::integer * 60 + extract(minute from h.ends_at)::integer) as to_m
      from public.staff st
      join public.working_hours h on h.salon_id = st.salon_id and h.weekday = v_dow
       and ((st.custom_hours and h.staff_id = st.id) or (not st.custom_hours and h.staff_id is null))
      where st.salon_id = p_salon and st.active
      order by st.id, h.starts_at
    loop
      v_m := q.from_m;
      v_end_m := q.to_m;
      while v_m < v_end_m loop
        v_seed := pg_catalog.abs(
          pg_catalog.hashtext(p_salon::text || q.staff_id::text || v_day::text || v_m::text)::bigint
        );
        if v_seed % 100 < p_density then
          select ss.service_id into v_service
          from public.staff_services ss
          where ss.staff_id = q.staff_id and ss.salon_id = p_salon
          order by pg_catalog.md5(ss.service_id::text || v_seed::text)
          limit 1;
          v_minutes := app.service_minutes(p_salon, v_service, q.staff_id, false);
          if v_minutes is not null and v_m + v_minutes <= v_end_m then
            v_start := (v_day::timestamp + pg_catalog.make_interval(mins => v_m)) at time zone v_tz;
            v_end := v_start + pg_catalog.make_interval(mins => v_minutes);
            if not exists (
              select 1 from public.time_off t
              where t.staff_id = q.staff_id and t.during && pg_catalog.tstzrange(v_start, v_end, '[)')
            ) then
              select c.id, c.locale into v_client, v_locale
              from public.clients c
              where c.salon_id = p_salon
              order by pg_catalog.md5(c.id::text || v_seed::text)
              limit 1;
              -- Pasadas: completada (la mayoría), falta de asistencia o anulada.
              -- Futuras: confirmada, y una de cada doce anulada.
              v_cancel := (v_end < pg_catalog.now() and v_seed % 11 = 0)
                          or (v_end >= pg_catalog.now() and v_seed % 12 = 0);
              v_status := case
                when v_end < pg_catalog.now() then (case when v_seed % 17 = 0 then 'no_show' else 'completed' end)::public.appointment_status
                else 'confirmed'::public.appointment_status
              end;
              begin
                insert into public.appointments (salon_id, client_id, status, source, starts_at, ends_at, locale)
                values (p_salon, v_client, v_status,
                        (case when v_seed % 5 = 0 then 'walk_in' when v_seed % 3 = 0 then 'online' else 'manual' end)::public.appointment_source,
                        v_start, v_end, v_locale)
                returning id into v_appointment;

                insert into public.appointment_items (appointment_id, salon_id, position, service_id, staff_id, service_name, duration_minutes)
                select v_appointment, p_salon, 1, sv.id, q.staff_id, sv.name, v_minutes
                from public.services sv where sv.id = v_service;

                perform app.insert_segments(v_appointment, p_salon, q.staff_id, v_service, v_start, false);

                if v_cancel then
                  update public.appointments set status = 'cancelled' where id = v_appointment;
                end if;
              exception when exclusion_violation then
                null;
              end;
            end if;
            v_m := v_m + ((v_minutes + 14) / 15) * 15;
            continue;
          end if;
        end if;
        v_m := v_m + 30;
      end loop;
    end loop;
  end loop;
end;
$$;

revoke all on function app.demo_fill_appointments(uuid, date, date, integer) from public;

comment on function app.demo_fill_appointments(uuid, date, date, integer) is
  'Rellena de citas inventadas un salón demo entre dos fechas, según su horario y con la ocupación dada (porcentaje de horas). Solo con el modo prueba.';

create function app.demo_history_seed()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_names text[] := array[
    'Marta Soler', 'Javi Ruiz', 'Lucía Pérez', 'Óscar Gil', 'Pere Vidal', 'Carla Mas',
    'Laia Font', 'Sara Ortega', 'Biel Ferrer', 'Aina Sastre', 'Toni Vicens', 'Maria Alcover',
    'Nico Bauzà', 'Irene Roca', 'Hugo Prats', 'Clara Serra'
  ];
  v_today date;
  r record;
begin
  if not app.test_mode() then
    raise exception 'demo only in test mode' using errcode = '42501';
  end if;

  v_today := (pg_catalog.now() at time zone 'Europe/Madrid')::date;

  -- Las de Manacor no tenían clientes: ocho inventados por salón.
  insert into public.clients (salon_id, name, phone, locale)
  select s.id,
         v_names[(((pg_catalog.right(s.id::text, 2))::integer % 16) + k) % 16 + 1],
         pg_catalog.format('+34600%s', pg_catalog.lpad((((pg_catalog.right(s.id::text, 2))::integer) * 100 + k)::text, 6, '0')),
         s.default_locale
  from public.salons s
  cross join pg_catalog.generate_series(1, 8) k
  where app.is_demo_salon(s.id) and s.slug like 'demo-manacor-%';

  -- Ocupación entre el 30 % y el 60 %, distinta en cada salón.
  -- 1. Historial de tres meses: los 12 primeros salones demo del listado público
  --    (mismo orden que public.list_salons: población, nombre).
  for r in
    select s.id,
           30 + (pg_catalog.abs(pg_catalog.hashtext(s.id::text)) % 31) as density
    from public.salons s
    where app.is_demo_salon(s.id)
    order by app.search_fold(app.salon_city(s.address)) nulls last, s.name, s.slug
    limit 12
  loop
    perform app.demo_fill_appointments(r.id, v_today - 90, v_today - 1, r.density);
  end loop;

  -- 2. Manacor: citas desde hoy hasta el 31 de diciembre de 2026 (fin de la demo).
  for r in
    select s.id,
           30 + (pg_catalog.abs(pg_catalog.hashtext(s.id::text)) % 31) as density
    from public.salons s
    where app.is_demo_salon(s.id) and s.slug like 'demo-manacor-%'
  loop
    perform app.demo_fill_appointments(r.id, v_today, date '2026-12-31', r.density);
  end loop;
end;
$$;

revoke all on function app.demo_history_seed() from public;

comment on function app.demo_history_seed() is
  'Añade a la demo tres meses de historial en los 12 primeros salones del listado y citas hasta el 31-12-2026 en los de Manacor. Solo con el modo prueba, después de app.demo_manacor_seed().';

create or replace function app.demo_refresh()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not app.test_mode() then
    raise exception 'demo only in test mode' using errcode = '42501';
  end if;
  perform app.demo_reset();
  perform app.demo_seed_december();
  perform app.demo_manacor_seed();
  perform app.demo_history_seed();
end;
$$;

comment on function app.demo_refresh() is
  'Restablece la demo (app.demo_reset) y le añade las peluquerías y citas de diciembre, las de Manacor y el historial.';
