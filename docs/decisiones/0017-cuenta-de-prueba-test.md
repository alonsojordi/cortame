# ADR 0017 · Cuenta de prueba test/test en lugar de las entradas de demostración

Fecha: 2026-11-30 · Estado: aceptada · Sustituye en parte: ADR 0005 y ADR 0012 · Requisitos: RNF-35 · RGPD art. 5.1.c y 25

## Contexto
La web de prueba tenía varias entradas a medida: la cuenta compartida del ADR 0005, y el botón "Activar modo test" con la entrada como gestor y como administrador del ADR 0012. Jordi prefiere probar la funcionalidad real, que ahora existe: entrar con email y contraseña (ADR 0015) y buscar un salón sin cuenta para reservar (ADR 0013). Para probar basta una cuenta de prueba conocida.

## Decisión
- **Se quitan** el botón "Activar modo test", las entradas por rol, la cuenta compartida de `TEST_LOGIN_ENABLED` y el administrador de demostración. La variable `TEST_LOGIN_ENABLED` ya no se usa y puede borrarse de Vercel.
- **La cuenta de prueba:** usuario `test`, contraseña `test`. Entra como propietario de las dos peluquerías demo.
  - Supabase Auth identifica a las personas por correo. En la web de prueba, `test` se cambia por `test@example.com` antes de entrar (`apps/web/server/auth/test-user.ts`). Solo ocurre con el modo prueba encendido en la web (ADR 0010).
  - Auth exige al menos 8 caracteres con letras y números al crear o cambiar una contraseña desde su API (`supabase/config.jsonc`). Esa regla no se baja, porque valdría también para producción. La cuenta se crea en la base de datos con `app.demo_reset()`, que guarda la contraseña con bcrypt ([pgcrypto](https://www.postgresql.org/docs/current/pgcrypto.html)) igual que Auth. Iniciar sesión con ella funciona y Auth solo avisa de que es débil.
  - Cada noche, y tras cada despliegue a staging, `app.demo_reset()` borra y vuelve a crear la cuenta y las dos peluquerías con sus citas (ADR 0012). Si alguien le cambia la contraseña o crea otra cosa dentro de los salones demo, vuelve al estado inicial.
- **Nunca en producción.** `app.demo_reset()` se niega si `app.environment.test_mode` está apagado, y solo la ejecuta el rol `postgres`, desde el seed, `supabase-staging.yml` y `demo-diaria.yml`. El proyecto de producción nace con el modo apagado y sin ese workflow: la cuenta no existe. Aun así, sin modo prueba la web no trata `test` de forma especial.
- **La administración no es pública.** Ya no hay administrador demo: `/admin` es solo para las cuentas de `PLATFORM_ADMIN_EMAILS`, con MFA (ADR 0006). Los clientes no necesitan cuenta (ADR 0013).
- **La cuenta es compartida,** así que no puede activar la MFA de verdad (ADR 0012): al pulsar "Empezar" se explica por qué y no se crea ningún factor.
- La página de entrar con contraseña, en la web de prueba, dice cuál es el usuario y la contraseña.

## Alternativas descartadas
- **Bajar el mínimo de contraseña a 4 caracteres solo en staging.** El `config.toml` de staging se genera desde el de local, y una regla distinta en staging acaba llegando a producción. Además, cualquier amigo podría crear una cuenta con una contraseña débil.
- **Un usuario sin correo.** Auth no lo permite.
- **Mantener un administrador demo.** Necesitaba un camino especial hacia `/admin` y filtrar sus datos. Con la cuenta de Jordi es más sencillo y más seguro.

## Consecuencias
- Pruebas: `supabase/tests/demo.test.sql` (una sola cuenta demo, contraseña con bcrypt, sin administrador demo, nada si el modo está apagado) y e2e `cuenta-test.spec.ts` y `sin-modo-prueba/sin-cuenta-test.spec.ts`.
- Una cuenta con contraseña conocida es un riesgo si alguien mete datos reales. El aviso de versión de prueba, el aviso en las páginas de los salones demo y el restablecimiento nocturno lo reducen (RGPD art. 25).
- Al salir del modo prueba, ver `docs/06-limitaciones-y-mejoras.md`.
