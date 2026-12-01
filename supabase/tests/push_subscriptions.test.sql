-- Avisos push (RF-44; ADR 0022): cada persona solo ve y borra sus dispositivos, solo los
-- miembros de un salón pueden registrarlos y las claves no se leen desde el navegador.
begin;

select plan(24);

insert into auth.users (id, email, aud, role)
values
  ('a1111111-0000-4000-8000-000000000001', 'owner-a@test.local', 'authenticated', 'authenticated'),
  ('b2222222-0000-4000-8000-000000000001', 'owner-b@test.local', 'authenticated', 'authenticated'),
  ('c3333333-0000-4000-8000-000000000001', 'cliente@test.local', 'authenticated', 'authenticated');

insert into public.salons (id, name, slug, default_locale)
values
  ('a1000000-0000-4000-8000-00000000000a', 'Avisos A', 'avisos-a', 'es'),
  ('b2000000-0000-4000-8000-00000000000b', 'Avisos B', 'avisos-b', 'es');

insert into public.memberships (salon_id, user_id, role)
values
  ('a1000000-0000-4000-8000-00000000000a', 'a1111111-0000-4000-8000-000000000001', 'owner'),
  ('b2000000-0000-4000-8000-00000000000b', 'b2222222-0000-4000-8000-000000000001', 'owner');

select ok(
  (select relrowsecurity from pg_class where oid = 'public.push_subscriptions'::regclass),
  'push_subscriptions tiene RLS activada'
);
select ok(
  not has_function_privilege('anon', 'public.register_push_subscription(text,text,text,text)', 'execute'),
  'anon no puede registrar dispositivos'
);

set local role authenticated;

-- ----- Propietaria de A
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal2')::text, true);

select lives_ok(
  $$ select public.register_push_subscription(
       'https://fcm.googleapis.com/fcm/send/aaaa',
       'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
       'tBHItJI5svbpez7KI4CCXg',
       'es') $$,
  'un miembro del salón registra su dispositivo'
);
select is(
  (select count(*)::int from public.push_subscriptions), 1, 've su dispositivo'
);
select throws_ok(
  $$ select p256dh from public.push_subscriptions $$,
  '42501', null, 'no puede leer las claves desde el navegador'
);
select throws_ok(
  $$ insert into public.push_subscriptions (user_id, endpoint, p256dh, auth_secret)
     values ('a1111111-0000-4000-8000-000000000001', 'https://fcm.googleapis.com/fcm/x',
       'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
       'tBHItJI5svbpez7KI4CCXg') $$,
  '42501', null, 'no inserta directamente: solo con la función'
);
select throws_ok(
  $$ select public.register_push_subscription('http://push.example.com/x',
       'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
       'tBHItJI5svbpez7KI4CCXg', 'es') $$,
  '23514', null, 'el endpoint tiene que ser https'
);
select throws_ok(
  $$ select public.register_push_subscription('https://fcm.googleapis.com/fcm/y', 'corta', 'tBHItJI5svbpez7KI4CCXg', 'es') $$,
  '23514', null, 'la clave p256dh tiene que tener el formato correcto'
);
select throws_ok(
  $$ select public.register_push_subscription('https://fcm.googleapis.com/fcm/y',
       'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
       'tBHItJI5svbpez7KI4CCXg', 'ES!') $$,
  '23514', null, 'el idioma tiene que ser un código válido'
);
select lives_ok(
  $$ select public.register_push_subscription(
       'https://fcm.googleapis.com/fcm/send/aaaa',
       'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
       'tBHItJI5svbpez7KI4CCXg',
       'ca') $$,
  'registrar dos veces el mismo dispositivo no lo duplica'
);
select is(
  (select count(*)::int from public.push_subscriptions), 1, 'sigue habiendo un solo dispositivo'
);

-- ----- Propietaria de B: no ve ni borra el dispositivo de A
select set_config('request.jwt.claims', json_build_object(
  'sub', 'b2222222-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal2')::text, true);

select is(
  (select count(*)::int from public.push_subscriptions), 0, 'otra persona no ve dispositivos ajenos'
);
select lives_ok(
  $$ delete from public.push_subscriptions $$, 'borrar sin filas propias no falla'
);

select throws_ok(
  $$ select public.register_push_subscription('https://localhost/x',
       'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
       'tBHItJI5svbpez7KI4CCXg', 'es') $$,
  '23514', null, 'solo se aceptan servicios de avisos de navegadores (nada de localhost)'
);
select throws_ok(
  $$ select public.register_push_subscription('https://169.254.169.254/latest',
       'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
       'tBHItJI5svbpez7KI4CCXg', 'es') $$,
  '23514', null, 'ni direcciones IP internas'
);
select throws_ok(
  $$ select public.register_push_subscription('https://fcm.googleapis.com.evil.example/x',
       'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
       'tBHItJI5svbpez7KI4CCXg', 'es') $$,
  '23514', null, 'ni un host que solo empieza como uno permitido'
);

-- Como mucho 10 dispositivos por persona
select lives_ok(
  $$ select public.register_push_subscription('https://fcm.googleapis.com/fcm/send/n' || g,
       'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
       'tBHItJI5svbpez7KI4CCXg', 'es') from generate_series(1, 12) g $$,
  'registrar muchos dispositivos no falla'
);
select ok(
  (select count(*)::int from public.push_subscriptions) <= 10, 'pero no se guardan más de 10'
);

-- ----- Una persona sin salón (cliente con cuenta) no puede registrar dispositivos
select set_config('request.jwt.claims', json_build_object(
  'sub', 'c3333333-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal1')::text, true);

select throws_ok(
  $$ select public.register_push_subscription('https://fcm.googleapis.com/fcm/z',
       'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
       'tBHItJI5svbpez7KI4CCXg', 'es') $$,
  '42501', 'not a salon member', 'quien no pertenece a un salón no registra dispositivos'
);

-- ----- Quien solo conoce el endpoint no se lo quita a su dueño (otras claves)
select set_config('request.jwt.claims', json_build_object(
  'sub', 'b2222222-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal2')::text, true);
select lives_ok(
  $$ select public.register_push_subscription('https://fcm.googleapis.com/fcm/send/aaaa',
       'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkX',
       'XXXXXXXXXXXXXXXXXXXXXX', 'es') $$,
  'con otras claves no falla, pero no se queda el dispositivo'
);
select is(
  (select count(*)::int from public.push_subscriptions where endpoint = 'https://fcm.googleapis.com/fcm/send/aaaa'),
  0, 'el dispositivo sigue siendo de su dueño'
);

-- ----- Si otra cuenta activa los avisos en el mismo navegador, el dispositivo pasa a ella
select set_config('request.jwt.claims', json_build_object(
  'sub', 'b2222222-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal2')::text, true);
select lives_ok(
  $$ select public.register_push_subscription(
       'https://fcm.googleapis.com/fcm/send/aaaa',
       'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
       'tBHItJI5svbpez7KI4CCXg', 'es') $$,
  'el dispositivo compartido pasa a la última cuenta que lo activa'
);
select is(
  (select count(*)::int from public.push_subscriptions where endpoint = 'https://fcm.googleapis.com/fcm/send/aaaa'),
  1, 'ahora lo ve la nueva cuenta'
);
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal2')::text, true);
select is(
  (select count(*)::int from public.push_subscriptions), 0, 'y la anterior ya no'
);

select * from finish();
rollback;
