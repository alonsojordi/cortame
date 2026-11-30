# ADR 0005 · Acceso de prueba sin correo en las previews

> **Sustituida por el ADR 0017:** el botón de la cuenta compartida y `TEST_LOGIN_ENABLED` se han quitado. En la web de prueba se entra con `test`/`test`.

Fecha: 2026-11-29 · Estado: aceptada

## Contexto
Jordi quiere probar los cambios de cada preview sin escribir su correo y esperar el enlace. El correo por defecto de Supabase tiene además un límite de 2 envíos por hora (ADR 0004).

## Decisión
En la página de acceso aparece un botón "Entrar como cuenta de prueba". Entra al momento con una cuenta de prueba (por defecto `pruebas@example.com`) y nunca con la cuenta real de nadie.

- **Cuándo se activa.** Solo si se cumplen todas estas condiciones, que el servidor vuelve a comprobar en cada petición (`apps/web/server/auth/test-login-config.ts`):
  - `TEST_LOGIN_ENABLED` vale exactamente `true`;
  - `VERCEL_ENV` no es `production`;
  - existe `SUPABASE_SECRET_KEY`.
- **Cómo entra.** Una Server Action usa la clave secreta (solo en el servidor) para crear la cuenta de prueba si no existe y generar un enlace de acceso con la API de administración de Supabase. Ese enlace se verifica en el propio servidor, así que no sale ningún correo.
- **Dónde se configura.** En Vercel, las dos variables se añaden solo al entorno Preview: `TEST_LOGIN_ENABLED` como tipo Config y `SUPABASE_SECRET_KEY` como tipo Secret. Producción no las tiene. Aunque las tuviera, el servidor rechaza el acceso por `VERCEL_ENV`.
- **Capa extra.** Las previews de Vercel ya piden iniciar sesión en Vercel para abrirlas.
- La cuenta de prueba sigue las mismas reglas que cualquier otra. Si crea un salón, se le propone la verificación en dos pasos, que puede aplazar (RNF-01, ADR 0007).

## Pruebas
- Unitarias: producción nunca lo activa, está apagado por defecto, solo admite exactamente `true` y no funciona sin clave.
- e2e: la CI lo activa y comprueba que se entra al panel en castellano y en catalán.

## Alternativas descartadas
- **Contraseña fija para la cuenta de prueba.** Habría que escribirla igualmente, y una contraseña compartida acaba filtrándose.
- **Acceso sin correo a la cuenta real de Jordi.** Si una preview quedara expuesta, cualquiera entraría como propietario de sus salones.

## Consecuencias
- La clave secreta de staging se guarda en Vercel (Preview). Supabase indica que se use solo en el servidor y nunca en el navegador (https://supabase.com/docs/guides/api/api-keys).
- Los cambios de variables en Vercel solo se aplican a los despliegues nuevos (https://vercel.com/docs/environment-variables).
- Cuando exista producción, el proyecto de producción no debe tener nunca `TEST_LOGIN_ENABLED`.
- En la rama `prueba`, la que usan los amigos (ADR 0010), `TEST_LOGIN_ENABLED` vale `false` con una variable solo para esa rama. Así, en una URL pública no aparece el acceso con la cuenta compartida. En su lugar, allí se ofrece la demo por rol, con cuentas compartidas que avisan y se restablecen (ADR 0012).
