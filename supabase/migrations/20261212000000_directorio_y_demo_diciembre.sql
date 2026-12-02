-- Listado público de peluquerías (RF-3D, ADR 0026) y demo ampliada con todo diciembre de 2026.
--
-- 1. Listado navegable: public.list_salons y public.list_salon_cities. Salen los mismos
--    salones y los mismos datos que en el buscador (ADR 0013): solo los que han elegido
--    aparecer (salons.listed) y, en modo prueba, los de la demo. Nombre, dirección, población
--    y enlace de reserva; nada de equipo, teléfonos ni clientes. Solo las llama el servidor
--    de la web (service_role).
-- 2. La población sale de la dirección (app.salon_city): lo que hay después de la última coma,
--    sin el código postal. Así no hace falta un campo nuevo en el alta del salón.
-- 3. Demo: app.demo_seed_december() añade nueve peluquerías en Mallorca y Barcelona y llena
--    de citas todo diciembre de 2026 en todas las peluquerías demo. No toca app.demo_reset():
--    app.demo_refresh() ejecuta primero esa y después esta.

-- ---------------------------------------------------------------------------
-- Población de una dirección
-- ---------------------------------------------------------------------------
-- "Carrer del Born 12, 07012 Palma" -> "Palma". Sin coma no hay población (null).
create function app.salon_city(p_address text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(
    pg_catalog.left(
      pg_catalog.btrim(
        pg_catalog.regexp_replace(
          pg_catalog.substring(p_address, '[^,]*$'),
          '^\s*[0-9]{5}\s*', ''
        )
      ),
      80
    ),
    ''
  )
  where p_address is not null and pg_catalog.strpos(p_address, ',') > 0;
$$;

revoke all on function app.salon_city(text) from public;

comment on function app.salon_city(text) is
  'Población de una dirección: el último tramo tras la coma, sin código postal (ADR 0026).';

-- ---------------------------------------------------------------------------
-- Listado de salones
-- ---------------------------------------------------------------------------
-- Con p_city, solo los de esa población (sin distinguir mayúsculas ni tildes). Máximo 100:
-- cuando haya más, habrá que paginar (docs/06).
create function public.list_salons(p_city text default null, p_include_demo boolean default false)
returns table (slug text, name text, address text, city text)
language sql
stable
security definer
set search_path = ''
as $$
  select s.slug, s.name, s.address, app.salon_city(s.address)
  from public.salons s
  where (s.listed or (p_include_demo and app.test_mode() and app.is_demo_salon(s.id)))
    and (
      pg_catalog.btrim(coalesce(p_city, '')) = ''
      or app.search_fold(app.salon_city(s.address)) = app.search_fold(pg_catalog.btrim(p_city))
    )
  order by app.search_fold(app.salon_city(s.address)) nulls last, s.name, s.slug
  limit 100;
$$;

revoke all on function public.list_salons(text, boolean) from public, anon, authenticated;
grant execute on function public.list_salons(text, boolean) to service_role;

comment on function public.list_salons(text, boolean) is
  'Listado público de los salones que han elegido aparecer (y los de la demo en modo prueba), con filtro por población. Máximo 100 (ADR 0026).';

-- Poblaciones con salones y cuántos hay en cada una, para el filtro.
create function public.list_salon_cities(p_include_demo boolean default false)
returns table (city text, salons integer)
language sql
stable
security definer
set search_path = ''
as $$
  select pg_catalog.min(app.salon_city(s.address)) as city, pg_catalog.count(*)::integer as salons
  from public.salons s
  where app.salon_city(s.address) is not null
    and (s.listed or (p_include_demo and app.test_mode() and app.is_demo_salon(s.id)))
  group by app.search_fold(app.salon_city(s.address))
  order by 2 desc, 1
  limit 100;
$$;

revoke all on function public.list_salon_cities(boolean) from public, anon, authenticated;
grant execute on function public.list_salon_cities(boolean) to service_role;

comment on function public.list_salon_cities(boolean) is
  'Poblaciones con salones visibles y cuántos tiene cada una (ADR 0026).';

-- ---------------------------------------------------------------------------
-- Demo: peluquerías de Mallorca y Barcelona y citas de todo diciembre de 2026
-- ---------------------------------------------------------------------------
-- Ids fijos: de5a0000-0000-4000-8000-0000000000NN con NN de 03 a 11 (01 y 02 son Toni y
-- Montse). Son demo porque solo tienen como propietaria a la cuenta demo (app.is_demo_salon),
-- así que app.demo_reset() las borra sin conocerlas.
-- Todo es inventado: nombres, teléfonos (+34600000xxx) y clientes. Las calles son reales,
-- los negocios no.
create function app.demo_seed_december()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_manager uuid;
  v_ids uuid[];
  r record;
  v_salon uuid;
  v_names text[] := array[
    'Marta Soler', 'Javi Ruiz', 'Lucía Pérez', 'Óscar Gil', 'Pere Vidal', 'Carla Mas',
    'Laia Font', 'Sara Ortega', 'Biel Ferrer', 'Aina Sastre', 'Toni Vicens', 'Maria Alcover',
    'Nico Bauzà', 'Irene Roca', 'Hugo Prats', 'Clara Serra'
  ];
  v_day date;
  v_i integer;
  q record;
  v_tz text;
  v_today date;
  v_dow integer;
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
begin
  if not app.test_mode() then
    raise exception 'demo only in test mode' using errcode = '42501';
  end if;

  select d.user_id into v_manager from app.demo_accounts d where d.kind = 'manager';
  if v_manager is null then
    raise exception 'demo_reset must run first' using errcode = 'P0002';
  end if;

  select pg_catalog.array_agg(pg_catalog.format('de5a0000-0000-4000-8000-%s', pg_catalog.lpad(n::text, 12, '0'))::uuid)
  into v_ids
  from pg_catalog.generate_series(3, 11) n;

  -- Se puede llamar dos veces: lo que ya hubiera de estos salones se borra primero.
  delete from public.appointments a where a.salon_id = any (v_ids);
  delete from public.salons s where s.id = any (v_ids);

  -- 1. Salones.
  insert into public.salons (id, name, slug, address, phone, time_zone, default_locale)
  select pg_catalog.format('de5a0000-0000-4000-8000-%s', pg_catalog.lpad(x.n::text, 12, '0'))::uuid,
         x.name, x.slug, x.address,
         pg_catalog.format('+346000001%s', pg_catalog.lpad(x.n::text, 2, '0')),
         'Europe/Madrid', x.locale
  from (values
    (3, 'Barbería Es Born (demo)', 'demo-barberia-es-born', 'Carrer del Born 12, 07012 Palma', 'es'),
    (4, 'Perruqueria Sa Gerreria (demo)', 'demo-perruqueria-sa-gerreria', 'Carrer de Sant Miquel 45, 07002 Palma', 'ca'),
    (5, 'Barberia Sóller (demo)', 'demo-barberia-soller', 'Carrer de la Lluna 5, 07100 Sóller', 'ca'),
    (6, 'Perruqueria Ca Na Joana (demo)', 'demo-perruqueria-ca-na-joana', 'Carrer Major 20, 07300 Inca', 'ca'),
    (7, 'Estilistas Manacor (demo)', 'demo-estilistas-manacor', 'Carrer Major 30, 07500 Manacor', 'es'),
    (8, 'Barberia Gràcia (demo)', 'demo-barberia-gracia', 'Carrer de Verdi 40, 08012 Barcelona', 'ca'),
    (9, 'Perruqueria Poblenou (demo)', 'demo-perruqueria-poblenou', 'Rambla del Poblenou 55, 08005 Barcelona', 'ca'),
    (10, 'Barbería Eixample (demo)', 'demo-barberia-eixample', 'Carrer d''Aragó 220, 08011 Barcelona', 'es'),
    (11, 'Peluquería Badalona Centro (demo)', 'demo-peluqueria-badalona', 'Carrer de Francesc Layret 18, 08911 Badalona', 'es')
  ) as x (n, name, slug, address, locale);

  insert into public.memberships (salon_id, user_id, role)
  select s, v_manager, 'owner' from pg_catalog.unnest(v_ids) s;

  -- Como los dos salones demo fijos, estos no pasan por create_salon: aceptan el contrato aquí.
  insert into public.processing_agreements (salon_id, version, accepted_by)
  select s, app.processing_agreement_version(), v_manager from pg_catalog.unnest(v_ids) s;

  -- 2. Equipo. Todos usan el horario del salón.
  insert into public.staff (salon_id, name, sort_order)
  select pg_catalog.format('de5a0000-0000-4000-8000-%s', pg_catalog.lpad(x.n::text, 12, '0'))::uuid,
         t.name, t.ord
  from (values
    (3, array['Biel', 'Joan', 'Miquel']),
    (4, array['Maria Antònia', 'Catalina', 'Aina']),
    (5, array['Tomeu', 'Pere']),
    (6, array['Joana', 'Margalida']),
    (7, array['Sofía', 'Rafa']),
    (8, array['Marc', 'Oriol', 'Pol']),
    (9, array['Laia', 'Anna', 'Clara']),
    (10, array['Álex', 'David', 'Sergio']),
    (11, array['Rosa', 'Nuria'])
  ) as x (n, names)
  cross join lateral pg_catalog.unnest(x.names) with ordinality as t (name, ord);

  -- 3. Servicios: barbería (salones 3, 5, 8, 10) o peluquería (el resto), en el idioma del
  --    salón. Precios en céntimos. Las fases son (duración, tipo): a = active, p = processing.
  insert into public.services (salon_id, name, category, price_cents, price_from, buffer_minutes, sort_order)
  select s.id,
         case when s.default_locale = 'ca' then t.name_ca else t.name_es end,
         case when s.default_locale = 'ca' then t.cat_ca else t.cat_es end,
         t.price, t.price_from, t.buffer, t.pos
  from public.salons s
  join (values
    (true, 1, 'Corte de pelo', 'Tall de cabell', 'Corte', 'Tall', 1500, false, 0),
    (true, 2, 'Corte y barba', 'Tall i barba', 'Corte', 'Tall', 2200, false, 5),
    (true, 3, 'Arreglo de barba', 'Arranjament de barba', 'Barba', 'Barba', 1000, false, 0),
    (true, 4, 'Afeitado clásico', 'Afaitat clàssic', 'Barba', 'Barba', 1500, false, 5),
    (true, 5, 'Corte infantil', 'Tall infantil', 'Corte', 'Tall', 1200, false, 0),
    (false, 1, 'Corte de pelo', 'Tall de cabell', 'Corte', 'Tall', 2500, false, 0),
    (false, 2, 'Lavar y peinar', 'Rentar i pentinar', 'Peinado', 'Pentinat', 1800, false, 0),
    (false, 3, 'Tinte', 'Tint', 'Color', 'Color', 4500, true, 5),
    (false, 4, 'Mechas', 'Metxes', 'Color', 'Color', 6000, true, 10),
    (false, 5, 'Corte infantil', 'Tall infantil', 'Corte', 'Tall', 1400, false, 0)
  ) as t (barber, pos, name_es, name_ca, cat_es, cat_ca, price, price_from, buffer)
    on t.barber = (s.id = any (array[
      'de5a0000-0000-4000-8000-000000000003', 'de5a0000-0000-4000-8000-000000000005',
      'de5a0000-0000-4000-8000-000000000008', 'de5a0000-0000-4000-8000-000000000010'
    ]::uuid[]))
  where s.id = any (v_ids);

  -- Fases por posición: barbería 1 = 30, 2 = 40, 3 = 20, 4 = 25, 5 = 20 (una fase activa);
  -- peluquería 1 = 45, 2 = 30, 3 = 30 + 30 de exposición + 15, 4 = 60 + 30 + 30, 5 = 30.
  insert into public.service_phases (service_id, salon_id, position, kind, duration_minutes)
  select sv.id, sv.salon_id, f.position, f.kind::public.service_phase_kind, f.minutes
  from public.services sv
  join public.salons s on s.id = sv.salon_id
  join (values
    (true, 1, 1, 'active', 30), (true, 2, 1, 'active', 40), (true, 3, 1, 'active', 20),
    (true, 4, 1, 'active', 25), (true, 5, 1, 'active', 20),
    (false, 1, 1, 'active', 45), (false, 2, 1, 'active', 30),
    (false, 3, 1, 'active', 30), (false, 3, 2, 'processing', 30), (false, 3, 3, 'active', 15),
    (false, 4, 1, 'active', 60), (false, 4, 2, 'processing', 30), (false, 4, 3, 'active', 30),
    (false, 5, 1, 'active', 30)
  ) as f (barber, service_pos, position, kind, minutes)
    on f.service_pos = sv.sort_order
   and f.barber = (s.id = any (array[
      'de5a0000-0000-4000-8000-000000000003', 'de5a0000-0000-4000-8000-000000000005',
      'de5a0000-0000-4000-8000-000000000008', 'de5a0000-0000-4000-8000-000000000010'
    ]::uuid[]))
  where sv.salon_id = any (v_ids);

  -- Todos hacen todo; el segundo profesional de cada salón tarda 10 minutos más en el color.
  insert into public.staff_services (staff_id, service_id, salon_id, extra_minutes)
  select st.id, sv.id, st.salon_id,
         case when st.sort_order = 2 and sv.category = 'Color' then 10 else 0 end
  from public.staff st
  join public.services sv on sv.salon_id = st.salon_id
  where st.salon_id = any (v_ids);

  -- 4. Horarios (1 = lunes ... 7 = domingo). Al crear un salón, un trigger pone uno por
  --    defecto: se cambia por el de la demo.
  delete from public.working_hours w where w.salon_id = any (v_ids);
  -- Barberías: lunes a viernes 9:30-14:00 y 16:00-20:00; sábado 9:00-14:00.
  insert into public.working_hours (salon_id, staff_id, weekday, starts_at, ends_at)
  select s.id, null::uuid, d, t.s, t.e
  from public.salons s
  cross join pg_catalog.generate_series(1, 5) d
  cross join (values ('09:30'::time, '14:00'::time), ('16:00'::time, '20:00'::time)) t (s, e)
  where s.id = any (array[
    'de5a0000-0000-4000-8000-000000000003', 'de5a0000-0000-4000-8000-000000000005',
    'de5a0000-0000-4000-8000-000000000008', 'de5a0000-0000-4000-8000-000000000010'
  ]::uuid[])
  union all
  select s.id, null::uuid, 6, '09:00'::time, '14:00'::time
  from public.salons s
  where s.id = any (array[
    'de5a0000-0000-4000-8000-000000000003', 'de5a0000-0000-4000-8000-000000000005',
    'de5a0000-0000-4000-8000-000000000008', 'de5a0000-0000-4000-8000-000000000010'
  ]::uuid[]);
  -- Peluquerías: martes a sábado 10:00-19:00 (lunes y domingo cerrado).
  insert into public.working_hours (salon_id, staff_id, weekday, starts_at, ends_at)
  select s.id, null::uuid, d, '10:00'::time, '19:00'::time
  from public.salons s
  cross join pg_catalog.generate_series(2, 6) d
  where s.id = any (v_ids)
    and s.id <> all (array[
      'de5a0000-0000-4000-8000-000000000003', 'de5a0000-0000-4000-8000-000000000005',
      'de5a0000-0000-4000-8000-000000000008', 'de5a0000-0000-4000-8000-000000000010'
    ]::uuid[]);

  -- Festivos de diciembre de 2026: 8 (Inmaculada), 25 (Navidad) y, en Barcelona y Badalona,
  -- el 26 (Sant Esteve). Y unas vacaciones del segundo profesional en los salones pares.
  insert into public.salon_closures (salon_id, starts_on, ends_on, name)
  select s.id, c.day, c.day, c.name
  from public.salons s
  cross join (values
    (date '2026-12-08', 'Inmaculada Concepción'),
    (date '2026-12-25', 'Navidad')
  ) c (day, name)
  where s.id = any (v_ids);
  insert into public.salon_closures (salon_id, starts_on, ends_on, name)
  select s.id, date '2026-12-26', date '2026-12-26', 'Sant Esteve'
  from public.salons s
  where s.id = any (array[
    'de5a0000-0000-4000-8000-000000000008', 'de5a0000-0000-4000-8000-000000000009',
    'de5a0000-0000-4000-8000-000000000010', 'de5a0000-0000-4000-8000-000000000011'
  ]::uuid[]);

  insert into public.time_off (salon_id, staff_id, during, all_day)
  select st.salon_id, st.id,
         pg_catalog.tstzrange(
           (timestamp '2026-12-14') at time zone 'Europe/Madrid',
           (timestamp '2026-12-17') at time zone 'Europe/Madrid', '[)'),
         true
  from public.staff st
  where st.salon_id = any (v_ids)
    and st.sort_order = 2
    and (pg_catalog.right(st.salon_id::text, 2))::integer % 2 = 0;

  -- 5. Ocho clientes inventados por salón.
  insert into public.clients (salon_id, name, phone, locale)
  select s.id,
         v_names[((n % 16) + k) % 16 + 1],
         pg_catalog.format('+34600%s', pg_catalog.lpad((n * 100 + k)::text, 6, '0')),
         s.default_locale
  from public.salons s
  cross join pg_catalog.generate_series(1, 8) k
  cross join lateral (select (pg_catalog.right(s.id::text, 2))::integer as n) z
  where s.id = any (v_ids);

  -- 6. Citas de todo diciembre de 2026 en todas las peluquerías demo. El reparto es fijo
  --    (sale de un hash del salón, el profesional, el día y la hora): cada vez que se
  --    restablece la demo queda igual. Se respeta el horario, los cierres y las ausencias, y
  --    si un hueco ya está ocupado (las citas de demo_reset) Postgres lo rechaza y se salta.
  v_today := (pg_catalog.now() at time zone 'Europe/Madrid')::date;
  for r in
    select s.id as salon_id, s.time_zone
    from public.salons s
    where app.is_demo_salon(s.id)
    order by s.id
  loop
    v_salon := r.salon_id;
    v_tz := r.time_zone;
    for v_i in 0..30 loop
      v_day := date '2026-12-01' + v_i;
      continue when exists (
        select 1 from public.salon_closures c
        where c.salon_id = v_salon and v_day between c.starts_on and c.ends_on
      );
      v_dow := extract(isodow from v_day)::integer;
      for q in
        select st.id as staff_id,
               (extract(hour from h.starts_at)::integer * 60 + extract(minute from h.starts_at)::integer) as from_m,
               (extract(hour from h.ends_at)::integer * 60 + extract(minute from h.ends_at)::integer) as to_m
        from public.staff st
        join public.working_hours h on h.salon_id = st.salon_id and h.weekday = v_dow
         and ((st.custom_hours and h.staff_id = st.id) or (not st.custom_hours and h.staff_id is null))
        where st.salon_id = v_salon and st.active
        order by st.id, h.starts_at
      loop
        v_m := q.from_m;
        v_end_m := q.to_m;
        while v_m < v_end_m loop
          v_seed := pg_catalog.abs(
            pg_catalog.hashtext(v_salon::text || q.staff_id::text || v_day::text || v_m::text)::bigint
          );
          -- Algo menos de la mitad de las horas, para que la agenda no quede llena.
          if v_seed % 100 < 30 then
            select ss.service_id into v_service
            from public.staff_services ss
            where ss.staff_id = q.staff_id and ss.salon_id = v_salon
            order by pg_catalog.md5(ss.service_id::text || v_seed::text)
            limit 1;
            v_minutes := app.service_minutes(v_salon, v_service, q.staff_id, false);
            if v_minutes is not null and v_m + v_minutes <= v_end_m then
              v_start := (v_day::timestamp + pg_catalog.make_interval(mins => v_m)) at time zone v_tz;
              v_end := v_start + pg_catalog.make_interval(mins => v_minutes);
              if not exists (
                select 1 from public.time_off t
                where t.staff_id = q.staff_id and t.during && pg_catalog.tstzrange(v_start, v_end, '[)')
              ) then
                select c.id, c.locale into v_client, v_locale
                from public.clients c
                where c.salon_id = v_salon
                order by pg_catalog.md5(c.id::text || v_seed::text)
                limit 1;
                v_status := case
                  when v_end < pg_catalog.now() then (case when v_seed % 17 = 0 then 'no_show' else 'completed' end)::public.appointment_status
                  else 'confirmed'::public.appointment_status
                end;
                begin
                  insert into public.appointments (salon_id, client_id, status, source, starts_at, ends_at, locale)
                  values (v_salon, v_client, v_status,
                          (case when v_seed % 5 = 0 then 'walk_in' else 'manual' end)::public.appointment_source,
                          v_start, v_end, v_locale)
                  returning id into v_appointment;

                  insert into public.appointment_items (appointment_id, salon_id, position, service_id, staff_id, service_name, duration_minutes)
                  select v_appointment, v_salon, 1, sv.id, q.staff_id, sv.name, v_minutes
                  from public.services sv where sv.id = v_service;

                  perform app.insert_segments(v_appointment, v_salon, q.staff_id, v_service, v_start, false);

                  -- Una de cada doce citas futuras, anulada: libera el hueco al instante.
                  if v_status = 'confirmed' and v_seed % 12 = 0 then
                    update public.appointments set status = 'cancelled' where id = v_appointment;
                  end if;
                exception when exclusion_violation then
                  null;
                end;
              end if;
              -- Siguiente hora libre tras esta cita, de 15 en 15 minutos.
              v_m := v_m + ((v_minutes + 14) / 15) * 15;
              continue;
            end if;
          end if;
          v_m := v_m + 30;
        end loop;
      end loop;
    end loop;
  end loop;
end;
$$;

revoke all on function app.demo_seed_december() from public;

comment on function app.demo_seed_december() is
  'Añade nueve peluquerías demo en Mallorca y Barcelona y citas de todo diciembre de 2026 en todas las peluquerías demo. Solo con el modo prueba, y después de app.demo_reset() (ADR 0026).';

-- Un solo punto de entrada para el seed local, staging y el workflow diario.
create function app.demo_refresh()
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
end;
$$;

revoke all on function app.demo_refresh() from public;

comment on function app.demo_refresh() is
  'Restablece la demo (app.demo_reset) y le añade las peluquerías y citas de diciembre (app.demo_seed_december).';
