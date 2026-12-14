-- Demo más realista (bloque 8 del Prompt C). Hasta ahora una misma clienta (Marta Soler en
-- Barbería Toni) podía tener siete citas el mismo día, y había solo cuatro u ocho clientes por
-- salón. Ante un salón piloto parecía falsa.
--
-- 1. app.demo_realistic_clients() (nueva) completa cada salón demo hasta 20-30 clientes con
--    nombres variados y reparte las citas de forma que nadie tenga dos el mismo día (y, por
--    tanto, nunca dos solapadas). Se llama al final de app.demo_refresh().
-- 2. app.demo_history_seed() sube la ocupación del historial a entre el 50 % y el 70 %.
-- Las migraciones anteriores ya están aplicadas en staging y no se editan: se sustituyen las
-- funciones aquí. Solo con el modo prueba.

create function app.demo_realistic_clients()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_first text[] := array[
    'Marta', 'Javi', 'Lucía', 'Óscar', 'Pere', 'Carla', 'Laia', 'Sara', 'Biel', 'Aina',
    'Toni', 'Maria', 'Nico', 'Irene', 'Hugo', 'Clara', 'Joan', 'Núria', 'Marc', 'Elena',
    'Pau', 'Andrea', 'Miquel', 'Paula', 'Gabi', 'Rosa', 'Tomeu', 'Noelia', 'Sergi', 'Eva'
  ];
  v_last text[] := array[
    'Soler', 'Ruiz', 'Pérez', 'Gil', 'Vidal', 'Mas', 'Font', 'Ortega', 'Ferrer', 'Sastre',
    'Vicens', 'Alcover', 'Bauzà', 'Roca', 'Prats', 'Serra', 'Moll', 'Garau', 'Rigo', 'Mir'
  ];
  r record;
  a record;
  v_have integer;
  v_target integer;
  v_client uuid;
  v_name text;
  v_locale text;
begin
  if not app.test_mode() then
    raise exception 'demo only in test mode' using errcode = '42501';
  end if;

  -- 1. Entre 20 y 30 clientes por salón (según un hash del salón, siempre el mismo).
  for r in
    select s.id, s.default_locale,
           20 + (pg_catalog.abs(pg_catalog.hashtext(s.id::text)) % 11) as target
    from public.salons s
    where app.is_demo_salon(s.id)
  loop
    select pg_catalog.count(*) into v_have from public.clients c where c.salon_id = r.id;
    v_target := r.target;
    insert into public.clients (salon_id, name, phone, locale)
    select r.id,
           v_first[(k * 7 + pg_catalog.abs(pg_catalog.hashtext(r.id::text)) % 30) % 30 + 1]
             || ' ' || v_last[(k * 3 + pg_catalog.abs(pg_catalog.hashtext(r.id::text || 'a')) % 20) % 20 + 1],
           pg_catalog.format('+34611%s', pg_catalog.lpad(k::text, 6, '0')),
           r.default_locale
    from pg_catalog.generate_series(v_have + 1, v_target) k
    on conflict on constraint clients_phone_per_salon_key do nothing;
  end loop;

  -- 2. Repartir las citas: como mucho una por cliente y día (hora local del salón).
  create temporary table pg_temp.demo_used (client_id uuid not null, day date not null, primary key (client_id, day))
    on commit drop;

  for a in
    select ap.id, ap.salon_id, (ap.starts_at at time zone s.time_zone)::date as day
    from public.appointments ap
    join public.salons s on s.id = ap.salon_id
    where app.is_demo_salon(ap.salon_id)
    order by ap.salon_id, ap.starts_at, ap.id
  loop
    select c.id, c.name, c.locale into v_client, v_name, v_locale
    from public.clients c
    where c.salon_id = a.salon_id
      and c.anonymized_at is null
      and not exists (
        select 1 from pg_temp.demo_used u where u.client_id = c.id and u.day = a.day
      )
    order by pg_catalog.md5(c.id::text || a.id::text)
    limit 1;

    if v_client is null then
      -- Más citas ese día que clientes: se crea uno más, para no repetir a nadie.
      insert into public.clients (salon_id, name, phone, locale)
      select a.salon_id,
             v_first[(n * 11) % 30 + 1] || ' ' || v_last[(n * 13) % 20 + 1],
             pg_catalog.format('+34622%s', pg_catalog.lpad(n::text, 6, '0')),
             s.default_locale
      from (select pg_catalog.count(*) + 1 as n from public.clients c where c.salon_id = a.salon_id) z
      cross join public.salons s
      where s.id = a.salon_id
      returning id, name, locale into v_client, v_name, v_locale;
    end if;

    insert into pg_temp.demo_used (client_id, day) values (v_client, a.day);
    update public.appointments
       set client_id = v_client, contact_name = v_name, locale = v_locale
     where id = a.id;
  end loop;

  drop table pg_temp.demo_used;
end;
$$;

revoke all on function app.demo_realistic_clients() from public;

comment on function app.demo_realistic_clients() is
  'Completa los clientes de cada salón demo hasta 20-30 y reparte las citas para que nadie tenga dos el mismo día. Solo con el modo prueba.';

-- ---------------------------------------------------------------------------
-- Historial con ocupación del 50 % al 70 %
-- ---------------------------------------------------------------------------
create or replace function app.demo_history_seed()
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

  insert into public.clients (salon_id, name, phone, locale)
  select s.id,
         v_names[(((pg_catalog.right(s.id::text, 2))::integer % 16) + k) % 16 + 1],
         pg_catalog.format('+34600%s', pg_catalog.lpad((((pg_catalog.right(s.id::text, 2))::integer) * 100 + k)::text, 6, '0')),
         s.default_locale
  from public.salons s
  cross join pg_catalog.generate_series(1, 8) k
  where app.is_demo_salon(s.id) and s.slug like 'demo-manacor-%';

  -- Ocupación entre el 50 % y el 70 %, distinta en cada salón.
  for r in
    select s.id,
           50 + (pg_catalog.abs(pg_catalog.hashtext(s.id::text)) % 21) as density
    from public.salons s
    where app.is_demo_salon(s.id)
    order by app.search_fold(app.salon_city(s.address)) nulls last, s.name, s.slug
    limit 12
  loop
    perform app.demo_fill_appointments(r.id, v_today - 90, v_today - 1, r.density);
  end loop;

  for r in
    select s.id,
           50 + (pg_catalog.abs(pg_catalog.hashtext(s.id::text)) % 21) as density
    from public.salons s
    where app.is_demo_salon(s.id) and s.slug like 'demo-manacor-%'
  loop
    perform app.demo_fill_appointments(r.id, v_today, date '2026-12-31', r.density);
  end loop;
end;
$$;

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
  perform app.demo_realistic_clients();
end;
$$;

comment on function app.demo_refresh() is
  'Restablece la demo (app.demo_reset) y le añade las peluquerías y citas de diciembre, las de Manacor y el historial, y al final reparte los clientes para que sean realistas.';
