# Cortame

Agenda y reservas online para peluquerías y barberías de 1 a 5 personas en España, sin comisión sobre los clientes propios del salón.

La documentación de producto, requisitos, arquitectura y diseño está en [`docs/`](docs). Las normas de trabajo están en [`CLAUDE.md`](CLAUDE.md).

## Requisitos

- Node.js LTS activa (ver `.nvmrc`) y pnpm (versión fijada en `packageManager`; `corepack enable` la activa).
- Docker, para Supabase local.

## Puesta en marcha

```bash
pnpm install
pnpm db:start                        # arranca Supabase local y aplica migraciones y seed
cp .env.example apps/web/.env.local  # rellena URL y clave publicable con la salida de `supabase status`
pnpm dev                             # http://localhost:3000
```

Para entrar en local, pide el enlace con `toni@example.com` o `montse@example.com` (usuarios del seed) y ábrelo desde Mailpit en http://localhost:54324. Con el modo prueba encendido (`CORTAME_TEST_MODE=true` en `apps/web/.env.local`), en «Entrar con contraseña» puedes usar el usuario `test` y la contraseña `test`, que entra como gestor de las dos peluquerías demo (ADR 0017).

## Comandos

| Comando                                      | Qué hace                                                                                 |
| -------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `pnpm dev`                                   | Web en desarrollo                                                                        |
| `pnpm lint` · `pnpm typecheck` · `pnpm test` | ESLint, TypeScript y Vitest en todos los paquetes                                        |
| `pnpm format`                                | Prettier                                                                                 |
| `pnpm db:start` · `pnpm db:stop`             | Supabase local                                                                           |
| `pnpm db:reset`                              | Recrea la BD con migraciones y `supabase/seed.sql`                                       |
| `pnpm db:test`                               | Tests pgTAP de RLS y restricciones                                                       |
| `pnpm db:types`                              | Regenera `packages/db/src/types.ts`                                                      |
| `pnpm e2e`                                   | Tests e2e y de accesibilidad (Playwright + axe); requiere `pnpm db:start` y `pnpm build` |
| `pnpm --filter @cortame/tokens build:css`    | Regenera `packages/tokens/tokens.css` tras cambiar un token                              |

Antes de dar una tarea por terminada: `pnpm lint && pnpm typecheck && pnpm test && pnpm db:test && pnpm e2e`.

## Estructura

| Ruta              | Contenido                                                           |
| ----------------- | ------------------------------------------------------------------- |
| `apps/web`        | Next.js 16 (App Router): web pública, login y panel                 |
| `packages/core`   | Lógica pura y esquemas Zod                                          |
| `packages/db`     | Tipos generados de Supabase                                         |
| `packages/i18n`   | Idiomas y mensajes ICU (es, ca, en, de, ar)                         |
| `packages/tokens` | Tokens de diseño y comprobador de contraste WCAG                    |
| `supabase/`       | Configuración, migraciones, tests pgTAP, seed y plantillas de email |

## Idiomas

Cada persona elige su idioma en la cabecera. El castellano va sin prefijo y el resto con prefijo (`/ca`, `/en`, `/de`, `/ar`). Cómo añadir un idioma: [`packages/i18n/README.md`](packages/i18n/README.md). Decisión: [ADR 0002](docs/decisiones/0002-autenticacion-e-idiomas.md).

## Previews y staging

- Cada PR genera una preview en Vercel (raíz `apps/web`, funciones en `fra1`). El enlace aparece en el comentario de Vercel en el PR.
- Las previews usan el proyecto Supabase `cortame-staging` (Frankfurt). Variables en Vercel (entorno Preview): `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. `SITE_URL` es opcional: si falta, se usa la URL de la rama.
- El workflow `supabase-staging` aplica las migraciones, despliega la función `send-email` y sube la configuración de Auth (URL permitidas, hook de correo, caducidad del enlace) cuando cambian `supabase/`, `packages/email` o los textos. Necesita los secretos de repositorio `SUPABASE_ACCESS_TOKEN` y `SUPABASE_DB_PASSWORD`.
- Correos de acceso en el idioma de cada persona (ADR 0004). Los envía la función `supabase/functions/send-email` con Resend. Para activarlo en staging, añade el secreto de repositorio `RESEND_API_KEY` y, si tienes dominio propio, la variable `EMAIL_FROM` (por ejemplo `Cortame <hola@tudominio.es>`). Sin la clave, staging usa el correo por defecto de Supabase, en inglés.
- Cuenta de prueba (ADR 0017): con `CORTAME_TEST_MODE=true` (tipo Config) y `SUPABASE_SECRET_KEY` (tipo Secret, la clave secreta de staging) en Preview, en «Entrar con contraseña» se entra con el usuario `test` y la contraseña `test`. Nunca en producción. `TEST_LOGIN_ENABLED` ya no se usa.
- Administración de la plataforma en `/admin` (ADR 0006): en Vercel, `PLATFORM_ADMIN_EMAILS` (tipo Secret, los correos de administración separados por comas) y `SUPABASE_SECRET_KEY` (tipo Secret). Exige la verificación en dos pasos.
- En local y en la CI, los correos van a Mailpit (http://127.0.0.1:54324).
- Limitaciones de los planes gratuitos y mejoras futuras: `docs/06-limitaciones-y-mejoras.md`.
