# ADR 0010 · Modo prueba por entorno y MFA obligatoria desde la primera cita

Fecha: 2026-11-29 · Estado: aceptada · Actualiza: ADR 0007 · Requisitos: RNF-01, RNF-35 · RGPD art. 5.1.c y 25

## Contexto
Durante un tiempo, Cortame solo lo van a probar unos amigos. Mientras dure esa fase:
- la MFA de los propietarios debe poder aplazarse, como en el ADR 0007, para que probar Cortame sea sencillo;
- todo el mundo tiene que ver que es una versión de prueba, para que nadie meta datos reales de otras personas (minimización y protección de datos desde el diseño, RGPD art. 5.1.c y 25).

El ADR 0007 pedía revisar el aplazamiento de la MFA antes de abrir las reservas al público. Las reservas ya existen, y cada cita guarda datos de un cliente.

## Decisión

### Un modo prueba por entorno, que se enciende en el servidor
- **En la web.** La variable `CORTAME_TEST_MODE` lo enciende si vale exactamente `true` y `VERCEL_ENV` no es `production` (`apps/web/server/env/test-mode.ts`). Si falta o vale otra cosa, el modo queda apagado (fallo seguro). En Vercel es de tipo Config y va solo en Preview. No hay ningún interruptor en la interfaz.
- **En la base de datos.** La tabla `app.environment` tiene una sola fila y guarda el modo de ese proyecto de Supabase. La migración la crea apagada. Está en el esquema `app`, que la API no publica, y tiene RLS sin políticas ni permisos para `anon` ni `authenticated`. Solo la cambia el workflow del entorno, con la contraseña de la base de datos:
  - `supabase-staging.yml` la enciende en staging;
  - el futuro workflow de producción no la tocará.
- La web consulta el modo de la base de datos con `public.is_test_mode()`, solo para leerlo.

### MFA de propietarios
- **Con el modo prueba:** se puede aplazar, como en el ADR 0007.
- **Sin el modo prueba:** se puede aplazar solo mientras ninguno de sus salones tenga una cita. Desde la primera cita es obligatoria. Cuenta cualquier cita, también las apuntadas por el salón y las canceladas, porque todas guardan datos de un cliente.
- **Una vez activada,** se exige siempre (`aal2`), en los dos modos.
- **La base de datos aplica la regla** en `app.owner_mfa_ok()`, que ya usan todas las políticas de escritura de propietario. La función es verdadera si:
  - la sesión está en `aal2`;
  - o la persona no tiene ningún factor verificado y, además, el modo prueba está encendido o sus salones no tienen citas.
- **La web aplica la misma regla** (`apps/web/server/auth/mfa-policy.ts`). Solo deja aplazar si el modo prueba está encendido en la web y en la base de datos a la vez. Si no coinciden, gana la regla estricta, para que la web nunca ofrezca algo que la base de datos rechazaría. Cuando ya no se puede aplazar:
  - el panel lleva a la activación;
  - la página de activación no muestra "Configurar más tarde" y explica por qué.
- `/admin` sigue exigiendo siempre la MFA (ADR 0006).

### Lo que se ve en modo prueba
- **Aviso en todas las páginas.** En la cabecera aparece "Versión de prueba: no uses datos reales de otras personas.", en el idioma elegido (`common.testBanner`), también en árabe de derecha a izquierda. Es una línea de texto con `role="note"`, sin ventana emergente ni colores nuevos (`docs/05-diseno.md`).
- **Correos.** El asunto empieza por el prefijo del idioma del correo (`email.testPrefix`), por ejemplo "[Prueba]" o "[Prova]":
  - los correos de citas lo leen de `CORTAME_TEST_MODE`, en la web;
  - el correo de acceso lo lee del secreto `CORTAME_TEST_MODE` de la función `send-email`, que guarda el workflow de staging.
- **`noindex`.** Todas las páginas llevan `<meta name="robots" content="noindex, nofollow">`. Hace falta porque Vercel no pone su cabecera `X-Robots-Tag: noindex` en una URL de preview abierta al público ([Environments, FAQ](https://vercel.com/docs/deployments/environments)).
- **Privacidad de la reserva.** El formulario y la página de privacidad dicen que es una prueba.
- **`/admin`.** Muestra el modo de la web y el de la base de datos, solo para consultarlo, y avisa si no coinciden.

### Dónde lo prueban los amigos (plan Hobby de Vercel, gratis)
- **Una rama `prueba`** que el workflow `rama-prueba.yml` actualiza en cada fusión con un commit propio que tiene exactamente los archivos de `main`. Con el mismo commit que `main`, Vercel no desplegaba la rama, porque ya lo había desplegado como producción. Es la única excepción a "ramas cortas" del ADR 0003: nadie trabaja en ella, y el push va sin `--force`.
- **Su dirección es `cortame-test.vercel.app`,** un dominio asignado a la rama en *Settings → Domains*, que es gratis en Hobby ([Assigning a domain to a Git branch](https://vercel.com/docs/domains/working-with-domains/assign-domain-to-a-git-branch)). Si Vercel no deja usar ese nombre `.vercel.app`, queda la URL de la rama, `cortame-git-prueba-alonsojordis-projects.vercel.app`. En esa rama, `SITE_URL` apunta al dominio para que el enlace mágico lleve allí.
- **Solo esa URL se abre al público,** con *Deployment Protection Exceptions*. Vercel lo incluye en todos los planes y quita la protección únicamente a los dominios de preview de la lista ([Deployment Protection Exceptions](https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/deployment-protection-exceptions)). El resto de previews sigue con *Standard Protection*.
- **El acceso de prueba (ADR 0005) no aparece allí.** `TEST_LOGIN_ENABLED=false` es una variable de Preview solo para la rama `prueba`. Vercel permite variables por rama en todos los planes ([Managing environment variables](https://vercel.com/docs/environment-variables/manage-across-environments)).
- **Descartados:**
  - los *Sharable Links*, porque en Hobby hay uno solo por cuenta y se comparte por despliegue ([Sharable Links](https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/sharable-links));
  - *Password Protection* y *Custom Environments*, porque son de pago ([precios](https://vercel.com/docs/deployment-protection/usage-and-pricing));
  - usar producción, porque el modo prueba no se enciende nunca con `VERCEL_ENV=production`.

## Alternativas descartadas
- **Interruptor en `/admin`.** Un clic equivocado, o una cuenta de administrador robada, dejaría sin MFA a todos los salones de producción. Con una variable y una fila que solo cambia el workflow, encenderlo exige acceso a Vercel o a GitHub.
- **Leer el modo de un parámetro de Postgres (`alter database ... set`).** Supabase no garantiza que se pueda cambiar desde la CLI en todos los planes, y es menos visible que una tabla con su test.
- **Que la web le pase el modo a la base de datos.** Cualquier cliente podría mandar el mismo valor y saltarse la regla.

## Consecuencias
- Migración `20261130030000_test_mode.sql`. Los tests pgTAP (`supabase/tests/test_mode.test.sql`) cubren:
  - los permisos de la tabla;
  - los dos modos, con y sin citas;
  - la MFA ya activada.
- En local y en la CI, el seed enciende el modo prueba, como en staging. Los e2e usan dos webs:
  - la principal, con el modo prueba;
  - otra sin él, para `e2e/sin-modo-prueba/`.
- El propietario de un salón de producción con citas y sin MFA no puede seguir usándolo hasta activarla.
- Al salir del modo prueba hay que seguir la lista de `docs/06-limitaciones-y-mejoras.md`.
