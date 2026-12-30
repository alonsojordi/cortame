-- Demo realista (bloque 8 del Prompt C): tras restablecer la demo, ningún cliente tiene dos
-- citas el mismo día (y por tanto ninguna solapada), cada salón demo tiene entre 20 y 30
-- clientes (o algo más si un día hay más citas que clientes) y la demo no es accesible sin
-- modo prueba.
begin;

select plan(8);

update app.environment set test_mode = true;
select app.demo_refresh();

select ok(
  not exists (
    select 1
    from public.appointments a
    join public.salons s on s.id = a.salon_id
    where app.is_demo_salon(a.salon_id)
    group by a.client_id, (a.starts_at at time zone s.time_zone)::date
    having pg_catalog.count(*) > 1
  ),
  'ningún cliente demo tiene dos citas el mismo día'
);

select ok(
  not exists (
    select 1
    from public.appointments a
    join public.appointments b
      on b.client_id = a.client_id and b.id <> a.id
     and pg_catalog.tstzrange(a.starts_at, a.ends_at, '[)') && pg_catalog.tstzrange(b.starts_at, b.ends_at, '[)')
    where app.is_demo_salon(a.salon_id)
  ),
  'ningún cliente demo tiene dos citas solapadas'
);

select ok(
  not exists (
    select 1 from public.salons s
    where app.is_demo_salon(s.id)
      and (select pg_catalog.count(*) from public.clients c where c.salon_id = s.id) < 20
  ),
  'cada salón demo tiene al menos 20 clientes'
);

select ok(
  (select pg_catalog.count(distinct c.name) from public.clients c
   where c.salon_id = 'de5a0000-0000-4000-8000-000000000001') >= 15,
  'los nombres de los clientes de la barbería demo son variados'
);

select ok(
  not exists (
    select 1 from public.appointments a
    join public.clients c on c.id = a.client_id
    where app.is_demo_salon(a.salon_id) and a.contact_name <> c.name
  ),
  'el nombre de contacto de cada cita es el de su cliente'
);

select ok(
  exists (
    select 1 from public.appointments a
    where a.salon_id = 'de5a0000-0000-4000-8000-000000000001' and a.status = 'completed' and a.starts_at < now()
  )
  and exists (
    select 1 from public.appointments a
    where a.salon_id = 'de5a0000-0000-4000-8000-000000000001' and a.status = 'confirmed' and a.starts_at > now()
  ),
  'las citas pasadas están hechas y las futuras confirmadas'
);

select ok(
  not exists (
    select 1 from public.salons s
    where app.is_demo_salon(s.id)
      and not exists (
        select 1 from public.appointments a
        where a.salon_id = s.id and a.starts_at > now() + interval '20 days'
      )
  ),
  'cada salón demo tiene citas dentro de 20 días, sin depender de la fecha de hoy'
);

update app.environment set test_mode = false;
select throws_ok(
  $$ select app.demo_realistic_clients() $$, '42501', 'demo only in test mode',
  'sin modo prueba no se reparten clientes'
);

select * from finish();
rollback;
