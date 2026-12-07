-- Demo: peluquerías de Manacor (municipio) con el nombre con el que figuran en OpenStreetMap.
--
-- Fuente: © colaboradores de OpenStreetMap, licencia ODbL (https://www.openstreetmap.org/copyright).
-- Consulta: etiqueta shop=hairdresser|barber dentro del límite administrativo de Manacor
-- (descargada el 2026-12-07). De cada negocio solo se usa su nombre comercial y la zona.
-- Cuatro de los 18 negocios no tienen nombre en OpenStreetMap: su nombre lo aportó Jordi tras
-- mirarlo en el mapa (Lapsus, Bigudí, Peluquería Balear y Anita Nails&Beauty). Se dejan fuera dos
-- sin nombre que Jordi no pudo identificar y dos con nombre y apellidos de una persona (no se
-- publican datos personales). Si OpenStreetMap añade alguno, se suma aquí.
--
-- Todo lo demás es inventado: el equipo, los servicios, los precios, el horario y el teléfono. No
-- hay citas: estos negocios no usan Cortame y la demo no debe dar a entender que sí.
-- Cada nombre lleva «(demo)» y la web avisa de que es una demo.
--
-- app.demo_manacor_seed() se ejecuta después de app.demo_seed_december() desde app.demo_refresh().

create function app.demo_manacor_seed()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_manager uuid;
  v_ids uuid[];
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
  from pg_catalog.generate_series(12, 29) n;

  delete from public.salons s where s.id = any (v_ids);

  insert into public.salons (id, name, slug, address, phone, time_zone, default_locale)
  select pg_catalog.format('de5a0000-0000-4000-8000-%s', pg_catalog.lpad(x.n::text, 12, '0'))::uuid,
         x.name || ' (demo)',
         'demo-manacor-' || x.slug,
         x.address,
         pg_catalog.format('+346000001%s', pg_catalog.lpad(x.n::text, 2, '0')),
         'Europe/Madrid', 'es'
  from (values
    (12, 'Llongueras Élite', 'llongueras-elite', 'Centro, 07500 Manacor'),
    (13, 'Contrastes', 'contrastes', 'Centro, 07500 Manacor'),
    (14, 'Clara', 'clara', 'Centro, 07500 Manacor'),
    (15, 'Bibi', 'bibi', 'Centro, 07500 Manacor'),
    (16, 'Eve', 'eve', 'Centro, 07500 Manacor'),
    (17, 'Xisca', 'xisca', 'Centro, 07500 Manacor'),
    (18, 'Piules', 'piules', 'Centro, 07500 Manacor'),
    (19, 'Amine', 'amine', 'Centro, 07500 Manacor'),
    (20, 'Marga', 'marga', 'Porto Cristo, 07680 Manacor'),
    (21, 'Marian', 'marian', 'Porto Cristo, 07680 Manacor'),
    (22, 'V&M', 'v-m', 'Porto Cristo, 07680 Manacor'),
    (23, 'Varela', 'varela', 'Porto Cristo, 07680 Manacor'),
    (24, 'Azabaxe', 'azabaxe', 'Porto Cristo, 07680 Manacor'),
    (25, 'Actualitat', 'actualitat', 'S''Illot, Manacor'),
    (26, 'Lapsus', 'lapsus', 'Centro, 07500 Manacor'),
    (27, 'Salón de peluquería y estética Bigudí', 'bigudi', 'Centro, 07500 Manacor'),
    (28, 'Peluquería Balear', 'balear', 'Centro, 07500 Manacor'),
    (29, 'Anita Nails&Beauty', 'anita-nails-beauty', 'Centro, 07500 Manacor')
  ) as x (n, name, slug, address);

  insert into public.memberships (salon_id, user_id, role)
  select s, v_manager, 'owner' from pg_catalog.unnest(v_ids) s;

  insert into public.processing_agreements (salon_id, version, accepted_by)
  select s, app.processing_agreement_version(), v_manager from pg_catalog.unnest(v_ids) s;

  -- Equipo inventado: dos profesionales por salón.
  insert into public.staff (salon_id, name, sort_order)
  select s, t.name, t.ord
  from pg_catalog.unnest(v_ids) s
  cross join (values ('Profesional 1', 1), ('Profesional 2', 2)) t (name, ord);

  insert into public.services (salon_id, name, category, price_cents, price_from, buffer_minutes, sort_order)
  select s, t.name, t.cat, t.price, t.price_from, t.buffer, t.pos
  from pg_catalog.unnest(v_ids) s
  cross join (values
    (1, 'Corte de pelo', 'Corte', 2500, false, 0),
    (2, 'Lavar y peinar', 'Peinado', 1800, false, 0),
    (3, 'Tinte', 'Color', 4500, true, 5),
    (4, 'Corte de barba', 'Barba', 1000, false, 0)
  ) t (pos, name, cat, price, price_from, buffer);

  insert into public.service_phases (service_id, salon_id, position, kind, duration_minutes)
  select sv.id, sv.salon_id, f.position, f.kind::public.service_phase_kind, f.minutes
  from public.services sv
  join (values
    (1, 1, 'active', 45), (2, 1, 'active', 30),
    (3, 1, 'active', 30), (3, 2, 'processing', 30), (3, 3, 'active', 15),
    (4, 1, 'active', 20)
  ) as f (service_pos, position, kind, minutes) on f.service_pos = sv.sort_order
  where sv.salon_id = any (v_ids);

  insert into public.staff_services (staff_id, service_id, salon_id, extra_minutes)
  select st.id, sv.id, st.salon_id, 0
  from public.staff st
  join public.services sv on sv.salon_id = st.salon_id
  where st.salon_id = any (v_ids);

  -- Horario inventado: martes a sábado, de 10:00 a 19:00.
  delete from public.working_hours w where w.salon_id = any (v_ids);
  insert into public.working_hours (salon_id, staff_id, weekday, starts_at, ends_at)
  select s, null::uuid, d, '10:00'::time, '19:00'::time
  from pg_catalog.unnest(v_ids) s
  cross join pg_catalog.generate_series(2, 6) d;
end;
$$;

revoke all on function app.demo_manacor_seed() from public;

comment on function app.demo_manacor_seed() is
  'Añade a la demo las peluquerías de Manacor (nombres de OpenStreetMap, ODbL) con equipo, servicios y horario inventados y sin citas. Solo con el modo prueba y después de app.demo_reset().';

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
end;
$$;

comment on function app.demo_refresh() is
  'Restablece la demo (app.demo_reset) y le añade las peluquerías y citas de diciembre y las de Manacor.';
