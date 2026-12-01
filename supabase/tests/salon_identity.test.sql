-- Identidad del salón, bucket de imágenes y visitas por origen (ADR 0020).
-- Acceso cruzado: el owner de A no escribe imágenes en la carpeta de B ni lee sus visitas.
begin;

select plan(24);

select has_column('public', 'salons', 'cancellation_policy', 'existe la política de cancelación');
select has_table('public', 'salon_visits', 'existe salon_visits');
select ok(
  (select relrowsecurity from pg_catalog.pg_class where oid = 'public.salon_visits'::regclass),
  'RLS activada en salon_visits'
);
select ok(
  (select not public from storage.buckets where id = 'salon-media'),
  'el bucket salon-media es privado'
);
select ok(
  not has_function_privilege('anon', 'public.record_salon_visit(uuid, text)', 'execute')
  and not has_function_privilege('authenticated', 'public.record_salon_visit(uuid, text)', 'execute'),
  'anon y authenticated no pueden contar visitas por la API'
);
select ok(
  has_function_privilege('service_role', 'public.record_salon_visit(uuid, text)', 'execute'),
  'el servidor sí cuenta visitas'
);

insert into auth.users (id, email, aud, role)
values
  ('a1111111-0000-4000-8000-0000000000e1', 'id-a@test.local', 'authenticated', 'authenticated'),
  ('b2222222-0000-4000-8000-0000000000e2', 'id-b@test.local', 'authenticated', 'authenticated'),
  ('c3333333-0000-4000-8000-0000000000e3', 'id-c@test.local', 'authenticated', 'authenticated');
insert into public.salons (id, name, slug)
values
  ('a1000000-0000-4000-8000-0000000000e1', 'Salón A Identidad', 'identidad-a'),
  ('b2000000-0000-4000-8000-0000000000e2', 'Salón B Identidad', 'identidad-b');
insert into public.memberships (user_id, salon_id, role)
values
  ('a1111111-0000-4000-8000-0000000000e1', 'a1000000-0000-4000-8000-0000000000e1', 'owner'),
  ('b2222222-0000-4000-8000-0000000000e2', 'b2000000-0000-4000-8000-0000000000e2', 'owner'),
  ('c3333333-0000-4000-8000-0000000000e3', 'a1000000-0000-4000-8000-0000000000e1', 'staff');

-- B ya activó la MFA: sus escrituras exigen aal2 (ADR 0007).
insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at)
values (gen_random_uuid(), 'b2222222-0000-4000-8000-0000000000e2', 'totp', 'verified', now(), now());

-- Restricciones de salons
select throws_ok(
  $$ update public.salons set logo_path = 'a1000000-0000-4000-8000-0000000000e1/logo-0123456789abcdef.webp'
     where id = 'a1000000-0000-4000-8000-0000000000e1' $$,
  '23514', null, 'un logotipo sin texto alternativo no se guarda'
);
select throws_ok(
  $$ update public.salons set logo_path = 'b2000000-0000-4000-8000-0000000000e2/logo-0123456789abcdef.webp', logo_alt = 'Logotipo'
     where id = 'a1000000-0000-4000-8000-0000000000e1' $$,
  '23514', null, 'la imagen tiene que estar en la carpeta de su salón'
);
select throws_ok(
  $$ update public.salons set instagram = 'no valido!' where id = 'a1000000-0000-4000-8000-0000000000e1' $$,
  '23514', null, 'el usuario de Instagram se valida'
);
select lives_ok(
  $$ update public.salons set logo_path = 'a1000000-0000-4000-8000-0000000000e1/logo-0123456789abcdef.webp',
       logo_alt = 'Logotipo de Salón A', instagram = 'salon_a'
     where id = 'a1000000-0000-4000-8000-0000000000e1' $$,
  'una identidad correcta se guarda'
);

-- Visitas
select lives_ok(
  $$ select public.record_salon_visit('a1000000-0000-4000-8000-0000000000e1', 'instagram') $$,
  'se cuenta una visita'
);
select lives_ok(
  $$ select public.record_salon_visit('a1000000-0000-4000-8000-0000000000e1', 'instagram') $$,
  'se cuenta otra'
);
select is(
  (select visits from public.salon_visits where salon_id = 'a1000000-0000-4000-8000-0000000000e1' and origin = 'instagram'),
  2, 'las visitas del mismo día y origen se suman'
);
select throws_ok(
  $$ select public.record_salon_visit('a1000000-0000-4000-8000-0000000000e1', 'juan@correo.com') $$,
  '23514', null, 'un origen fuera de la lista se rechaza'
);
select lives_ok(
  $$ select public.record_salon_visit('b2000000-0000-4000-8000-0000000000e2', 'google') $$,
  'visita en el salón B'
);

set local role authenticated;

-- Owner A con MFA
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-0000000000e1', 'role', 'authenticated', 'aal', 'aal2')::text, true);

select is(
  (select count(*)::int from public.salon_visits), 1,
  'el owner de A solo ve las visitas de su salón'
);
select lives_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id)
     values ('salon-media', 'a1000000-0000-4000-8000-0000000000e1/logo-0123456789abcdef.webp', 'a1111111-0000-4000-8000-0000000000e1') $$,
  'el owner de A sube una imagen a su carpeta'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id)
     values ('salon-media', 'b2000000-0000-4000-8000-0000000000e2/logo-0123456789abcdef.webp', 'a1111111-0000-4000-8000-0000000000e1') $$,
  '42501', null, 'el owner de A no sube imágenes a la carpeta de B'
);

-- Personal (staff) del salón A: ve las imágenes pero no sube ni ve visitas
select set_config('request.jwt.claims', json_build_object(
  'sub', 'c3333333-0000-4000-8000-0000000000e3', 'role', 'authenticated', 'aal', 'aal2')::text, true);

select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id)
     values ('salon-media', 'a1000000-0000-4000-8000-0000000000e1/cover-0123456789abcdef.webp', 'c3333333-0000-4000-8000-0000000000e3') $$,
  '42501', null, 'el personal no sube imágenes'
);
select is(
  (select count(*)::int from public.salon_visits), 0,
  'el personal no ve las visitas'
);

-- Owner B con MFA activada pero sesión sin segundo factor (aal1): no sube imágenes
select set_config('request.jwt.claims', json_build_object(
  'sub', 'b2222222-0000-4000-8000-0000000000e2', 'role', 'authenticated', 'aal', 'aal1')::text, true);

select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id)
     values ('salon-media', 'b2000000-0000-4000-8000-0000000000e2/logo-0123456789abcdef.webp', 'b2222222-0000-4000-8000-0000000000e2') $$,
  '42501', null, 'con la MFA activada, subir una imagen exige aal2'
);

-- Owner B ni ve ni toca la carpeta de A
select set_config('request.jwt.claims', json_build_object(
  'sub', 'b2222222-0000-4000-8000-0000000000e2', 'role', 'authenticated', 'aal', 'aal2')::text, true);

select is(
  (select count(*)::int from storage.objects where bucket_id = 'salon-media'
   and name like 'a1000000-%'), 0,
  'el owner de B no ve las imágenes de A'
);

update storage.objects set owner_id = 'intruso' where bucket_id = 'salon-media';
reset role;
-- Storage bloquea el borrado directo con SQL (hay que usar su API), así que aquí solo se
-- comprueba que la política de borrado existe y exige ser owner del salón.
select ok(
  exists (
    select 1 from pg_catalog.pg_policies
    where schemaname = 'storage' and tablename = 'objects' and policyname = 'salon_media_delete'
      and qual like '%has_role%owner%'
  ),
  'el borrado de imágenes exige ser owner del salón'
);
select is(
  (select count(*)::int from storage.objects where owner_id = 'intruso'),
  0, 'el owner de B no cambia imágenes de A'
);

select * from finish();
rollback;
