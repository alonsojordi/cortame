# ADR 0012 · Demo por rol con datos que se restablecen

> **Actualización (ADR 0017):** el botón «Activar modo test», las entradas por rol y el administrador demo se han quitado. Siguen los datos de demostración, que se restablecen, y la cuenta compartida del gestor, que ahora entra con `test`/`test`.

Fecha: 2026-11-29 · Estado: aceptada · Relacionada: ADR 0005, 0006, 0007, 0010 · Requisitos: RNF-35 · RGPD art. 5.1.c y 25

## Contexto
Jordi quiere que en la web de prueba (`cortame-test.vercel.app`, ADR 0010) se pueda probar Cortame de principio a fin sin preparar nada:
- con datos ya creados: dos peluquerías con varios profesionales, direcciones, servicios, horarios y citas;
- eligiendo entrar como cliente, como gestor de peluquería o como administrador de la plataforma.

Sin un dominio propio, el enlace mágico no llega a los amigos (docs/06), así que hasta ahora no podían entrar como gestores. El acceso de prueba del ADR 0005 está apagado en esa web, para que no se comparta una cuenta que no se limpia nunca.

## Decisión

### Datos de demostración, siempre los mismos
- **`app.demo_reset()`** (migración `20261130040000_demo.sql`) borra y vuelve a crear:
  - dos cuentas demo, `demo-gestor@example.com` y `demo-admin@example.com`, apuntadas en `app.demo_accounts`;
  - "Barbería Toni (demo)" en València (castellano) y "Perruqueria Montse (demo)" en Barcelona (catalán), con 3 profesionales cada una;
  - 5 servicios por salón, uno con exposición y uno con precio "desde";
  - el horario del salón, un horario propio, unas vacaciones y un festivo;
  - clientes y citas inventados, de hace 2 días a dentro de 7, en la hora local del salón.
- **Todo es inventado:** correos `@example.com` (reservado, RFC 2606), clientes sin correo y teléfonos `+346000002xx` que no son de nadie.
- **Qué cuenta como demo.** Un salón es demo si es uno de los dos fijos o si todas las personas con acceso son cuentas demo. Al restablecer, se borra todo lo que el gestor demo haya creado. Nunca se borra un salón en el que haya alguien real.
- **Fallo seguro.** `app.demo_reset()` se niega si `app.environment.test_mode` está apagado. Solo la ejecuta el rol `postgres`: ni `anon`, ni `authenticated`, ni `service_role`.
- **Cuándo se restablece:**
  - en local y en la CI, con el seed;
  - en staging, tras cada despliegue (`supabase-staging.yml`);
  - cada noche a las 03:17 UTC (`demo-diaria.yml`). Los workflows programados de GitHub corren en la rama por defecto y gastan minutos gratuitos de Actions, unos 2 al día ([schedule](https://docs.github.com/actions/using-workflows/events-that-trigger-workflows#schedule), [facturación de Actions](https://docs.github.com/billing/managing-billing-for-github-actions/about-billing-for-github-actions)).

### Tres formas de entrar, solo con el modo prueba
En `/entrar` aparece "Prueba Cortame sin registrarte" solo si se cumplen todas estas condiciones:
- el modo prueba de la web está encendido (`CORTAME_TEST_MODE`, que nunca vale en producción);
- existe la clave secreta de Supabase en el servidor;
- la base de datos, también en modo prueba, anuncia la demo (`public.demo_directory()`, solo para `service_role`).

Están detrás de un botón "Activar modo test", debajo del acceso con email. Es un `<details>`: funciona sin JavaScript y el lector de pantalla anuncia si está abierto. Dentro también está la cuenta de prueba del ADR 0005, si `TEST_LOGIN_ENABLED` está encendido. En `/admin`, el bloque "Modo prueba" indica si la demo está disponible y, si no, qué falta: el modo prueba de la web, la clave secreta o los datos en la base de datos.

Las tres formas son estas:
- **Como cliente:** un enlace a la reserva pública de cada peluquería demo. El cliente no tiene cuenta, como en la app real (RF-31). La página del salón demo avisa: "lo que escribas aquí lo verá cualquiera que pruebe Cortame. Usa datos inventados".
- **Como gestor de peluquería:** una Server Action genera un enlace de acceso con la API de administración de Supabase y lo verifica en el servidor, como el ADR 0005. No sale ningún correo. Entra como propietario de las dos peluquerías demo. Como la cuenta es compartida y Supabase guarda un solo enlace por cuenta, si dos personas entran a la vez se reintenta.
- **Como administrador:** entra en `/admin` sin MFA. A cambio, solo ve los salones demo y no ve el total de cuentas. Los datos los lee con la clave secreta, filtrados por `public.demo_salon_ids()`.

No hace falta ninguna variable nueva en Vercel: se usan `CORTAME_TEST_MODE` y `SUPABASE_SECRET_KEY`, que ya están en Preview.

### Cuentas compartidas y MFA
- Nadie tendría el segundo factor de una cuenta compartida. Por eso a las cuentas demo nunca se les exige la MFA, y no la pueden activar: si alguien la activara, dejaría fuera a los demás.
- Sí se les propone, como a una cuenta real, para que la demo enseñe el flujo completo (petición de Jordi, 2026-11-29). El panel muestra el recordatorio y la página de activación es la normal, con "Configurar más tarde". Al pulsar "Empezar", `startTotpEnrollment` devuelve `demo` sin crear ningún factor en Supabase, y la página explica que en la demo no se activa.
- Si alguien la activara directamente contra la API de Auth, el siguiente restablecimiento borra la cuenta y la vuelve a crear, con sus factores y sesiones.
- La base de datos ya lo permite sin cambios: con el modo prueba encendido y sin factor, `app.owner_mfa_ok()` es verdadera (ADR 0010).
- Fuera del modo prueba, `public.demo_account_kind()` devuelve `null`: la cuenta demo de administración no entra en `/admin`, y la de gestor necesitaría la MFA como cualquier otra.

## Alternativas descartadas
- **Volver a encender `TEST_LOGIN_ENABLED` en la rama `prueba`.** La cuenta `pruebas@example.com` no tiene datos, no se limpia nunca y no avisa de que es compartida.
- **Un rol "administrador demo" en `PLATFORM_ADMIN_EMAILS`.** Vería los salones y el total de cuentas reales de los amigos.
- **Restablecer la demo en cada acceso.** Borraría lo que otra persona está probando en ese momento.
- **`pg_cron` en Supabase para el restablecimiento diario.** También es gratuito, pero el horario quedaría en una migración que también llegaría a producción. Con un workflow, todo queda en GitHub y solo apunta a staging.

## Consecuencias
- Los tests pgTAP (`supabase/tests/demo.test.sql`) cubren:
  - los permisos;
  - el fallo seguro sin modo prueba;
  - que nunca se borra un salón con alguien real y que se quita la MFA de la cuenta compartida;
  - el acceso cruzado entre la demo y una cuenta real.
- Los e2e son `e2e/demo.spec.ts` (los tres roles y la MFA que se ve pero no se activa, en móvil y escritorio, con axe) y `e2e/sin-modo-prueba/sin-demo.spec.ts`.
- El seed carga la demo. Los tests que contaban todas las citas de la base de datos ahora cuentan solo las de sus salones.
- Al salir del modo prueba, la demo deja de ofrecerse sola. Hay que borrar sus datos y los workflows (docs/06).
