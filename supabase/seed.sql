-- Datos ficticios para desarrollo local. Se cargan con `pnpm db:reset`.
-- Nada de datos reales: emails @example.com y teléfonos de prueba.
--
-- Para entrar: pide un enlace mágico para toni@example.com o montse@example.com
-- y ábrelo desde Mailpit (http://127.0.0.1:54324).

-- ---------------------------------------------------------------------------
-- Usuarios propietarios
-- ---------------------------------------------------------------------------
-- GoTrue no acepta NULL en las columnas de tokens al leer el usuario, por eso
-- se rellenan con cadena vacía. email_confirmed_at evita el paso de confirmación.
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new,
  email_change_token_current, phone_change, phone_change_token, reauthentication_token
)
values
  (
    '00000000-0000-0000-0000-000000000000', '11111111-1111-4111-8111-111111111111',
    'authenticated', 'authenticated', 'toni@example.com', '', now(),
    '{"provider":"email","providers":["email"]}', '{}', now(), now(),
    '', '', '', '', '', '', '', ''
  ),
  (
    '00000000-0000-0000-0000-000000000000', '22222222-2222-4222-8222-222222222222',
    'authenticated', 'authenticated', 'montse@example.com', '', now(),
    '{"provider":"email","providers":["email"]}', '{}', now(), now(),
    '', '', '', '', '', '', '', ''
  );

-- Identidad email: GoTrue la necesita para el inicio de sesión por enlace mágico.
insert into auth.identities (
  id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at
)
values
  (
    gen_random_uuid(), '11111111-1111-4111-8111-111111111111',
    '11111111-1111-4111-8111-111111111111', 'email',
    '{"sub":"11111111-1111-4111-8111-111111111111","email":"toni@example.com","email_verified":true}',
    now(), now(), now()
  ),
  (
    gen_random_uuid(), '22222222-2222-4222-8222-222222222222',
    '22222222-2222-4222-8222-222222222222', 'email',
    '{"sub":"22222222-2222-4222-8222-222222222222","email":"montse@example.com","email_verified":true}',
    now(), now(), now()
  );

-- ---------------------------------------------------------------------------
-- Salones
-- ---------------------------------------------------------------------------
insert into public.salons (id, name, slug, address, phone, time_zone, default_locale)
values
  (
    'aaaa1111-0000-4000-8000-000000000001', 'Barbería Toni', 'barberia-toni',
    'Carrer de Prova 1, 46001 Valencia', '+34600000001', 'Europe/Madrid', 'es'
  ),
  (
    'aaaa2222-0000-4000-8000-000000000002', 'Perruqueria Montse', 'perruqueria-montse',
    'Carrer de Mostra 2, 08001 Barcelona', '+34600000002', 'Europe/Madrid', 'ca'
  );

-- ---------------------------------------------------------------------------
-- Pertenencias
-- ---------------------------------------------------------------------------
insert into public.memberships (salon_id, user_id, role)
values
  ('aaaa1111-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'owner'),
  ('aaaa2222-0000-4000-8000-000000000002', '22222222-2222-4222-8222-222222222222', 'owner');

-- Los dos salones han aceptado el contrato de encargo vigente (RGPD art. 28, ADR 0018).
insert into public.processing_agreements (salon_id, version, accepted_by)
values
  ('aaaa1111-0000-4000-8000-000000000001', '2026-12-01', '11111111-1111-4111-8111-111111111111'),
  ('aaaa2222-0000-4000-8000-000000000002', '2026-12-01', '22222222-2222-4222-8222-222222222222');

-- ---------------------------------------------------------------------------
-- Modo prueba (ADR 0010): el entorno local y la CI funcionan como staging, con la MFA
-- aplazable aunque el salón tenga citas. Los tests pgTAP prueban los dos modos.
-- ---------------------------------------------------------------------------
update app.environment set test_mode = true;

-- ---------------------------------------------------------------------------
-- Demo (ADR 0012, 0026): cuenta demo y peluquerías de Mallorca y Barcelona con equipo, servicios, horarios y
-- citas. Es la misma función que usan staging tras cada despliegue y el workflow diario.
-- ---------------------------------------------------------------------------
select app.demo_refresh();
