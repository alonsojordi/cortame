# 03 · Arquitectura — Cortame

Estado: v0.1 · 2026-11-29 · Decisión de stack en `docs/decisiones/0001-stack.md`.

## 1. Visión general

Una sola base de código TypeScript en un monorepo, con dos aplicaciones que comparten la lógica de negocio:

| Pieza | Tecnología | Para quién | Fase |
|---|---|---|---|
| `apps/web` | Next.js 16 (App Router) | Web pública de cada salón, reserva del cliente, panel del salón en navegador, landing y textos legales. Instalable como PWA | 1 |
| `apps/mobile` | Expo (SDK 58 o superior) + Expo Router | App nativa iOS/Android **para el salón**: modo silla, notificaciones push nativas, agenda sin conexión | 1b |
| `packages/core` | TypeScript puro | Motor de huecos, reglas de negocio, esquemas de validación (Zod), tipos de dominio | 1 |
| `packages/db` | Tipos generados de Supabase + clientes tipados | Acceso a datos compartido por web y móvil | 1 |
| `packages/i18n` | Mensajes ICU: es (fuente), ca (nativo), en/de/ar (automático, RTL) | Textos de web, móvil y emails | 1 |
| `packages/tokens` | Tokens de diseño | Colores, tipografía y espaciado para CSS y React Native | 1 |
| `supabase/` | Postgres + Auth + Storage | Migraciones, políticas RLS, funciones, tests de base de datos | 1 |

**Por qué el cliente final no necesita instalar nada en Fase 1:** quien reserva lo hace desde un enlace de Instagram, Google o el QR del salón. Pedir que instale una app por cada peluquería frena la reserva. La app del cliente llega en Fase 3, con el marketplace, reutilizando `apps/mobile`.

```
                ┌──────────────────────────┐
 Cliente ──────▶│ apps/web (Next.js)       │──┐
 (navegador)    │ páginas públicas, SSR    │  │
                └──────────────────────────┘  │   ┌───────────────────┐
                ┌──────────────────────────┐  ├──▶│ Supabase (UE)     │
 Salón ────────▶│ apps/web panel / PWA     │──┤   │ Postgres + RLS    │
                └──────────────────────────┘  │   │ Auth, Storage     │
                ┌──────────────────────────┐  │   └───────────────────┘
 Salón ────────▶│ apps/mobile (Expo)       │──┘
 (iOS/Android)  └──────────────────────────┘
                     ▲ ambos importan packages/core, db, i18n, tokens
```

## 2. Estructura del repositorio

```
cortame/
├── CLAUDE.md
├── README.md
├── .env.example
├── package.json · pnpm-workspace.yaml · turbo.json
├── apps/
│   ├── web/
│   │   ├── app/
│   │   │   ├── [locale]/               idioma en la URL (es sin prefijo; ADR 0002)
│   │   │   │   ├── s/[slug]/               página pública y reserva
│   │   │   │   ├── (public)/cita/[token]/  gestionar cita (cancelar, cambiar)
│   │   │   │   ├── panel/                  panel del salón (requiere sesión)
│   │   │   │   └── (legal)/                privacidad, aviso legal, cookies, accesibilidad
│   │   │   └── auth/confirm/           canje del enlace mágico
│   │   ├── proxy.ts                    sesión, CSP con nonce e idioma
│   │   ├── server/                     server actions y lógica solo de servidor
│   │   └── e2e/                        tests Playwright
│   └── mobile/                         (Fase 1b)
├── packages/
│   ├── core/src/slots/                 motor de huecos + tests
│   ├── db/  · i18n/ · tokens/
├── supabase/
│   ├── migrations/                     SQL versionado
│   ├── tests/                          pgTAP: RLS y restricciones
│   └── seed.sql                        datos de prueba (2 salones ficticios)
├── docs/
│   └── decisiones/                     ADRs
└── .github/workflows/                  CI
```

Herramientas: **pnpm** (workspaces) + **Turborepo**, Node LTS activa, TypeScript estricto, ESLint + Prettier, Vitest, Playwright, Supabase CLI.

## 3. Modelo de datos (Fase 1)

Todas las tablas de negocio llevan `salon_id` y tienen RLS activada.

| Tabla | Contenido clave |
|---|---|
| `salons` | nombre, slug único, dirección, zona horaria, idioma, política de cancelación, antelaciones, Instagram, logotipo y portada con texto alternativo (bucket privado `salon-media`, ADR 0020) |
| `salon_visits` | visitas por día y origen de la página del salón: solo contadores, sin datos personales (ADR 0020) |
| `memberships` | `user_id`, `salon_id`, `role` (owner, staff, reception) |
| `staff` | profesional: nombre, color, foto, activo, `user_id` opcional, `custom_hours` (false = horario del salón) |
| `services` | nombre, categoría, precio o "desde", reservable online |
| `service_phases` | fases ordenadas de un servicio: `kind` (active, processing), duración |
| `staff_services` | qué profesional hace qué servicio y con qué duración propia |
| `working_hours` | horario semanal en hora local: del salón (`staff_id` nulo) o de un profesional; día ISO 1-7, inicio y fin (`time`), hasta 2 tramos por día |
| `time_off` | bloqueos y ausencias de cada profesional (`during tstzrange` en UTC, fin excluido; `all_day`) |
| `salon_closures` | festivos y cierres del salón, en días de su calendario (`date`, ambos incluidos) |
| `clients` | por salón: nombre, teléfono E.164, email, idioma, notas privadas, ausencias |
| `appointments` | cliente, estado, origen (online, manual, walk-in), notas, y el nombre y el email que se dieron para esa cita (`contact_name`, `contact_email`, ADR 0019) |
| `appointment_items` | servicios de una cita, en orden |
| `appointment_segments` | tramos de tiempo por profesional: `during tstzrange`, `kind` |
| `booking_tokens` | hash del token de gestión de cita, caducidad, uso |
| `notification_outbox` | emails y push pendientes (patrón outbox, reintentos) |
| `audit_log` | quién, qué, cuándo, sobre qué; solo inserción |

### Anti-solape garantizado en base de datos
```sql
create extension if not exists btree_gist;

alter table appointment_segments
  add constraint no_overlap_per_staff
  exclude using gist (staff_id with =, during with &&)
  where (kind = 'active' and is_blocking);
```
- Solo bloquean los tramos `active`; los de exposición (`processing`) dejan libre al profesional.
- `is_blocking` pasa a `false` al cancelar, liberando el hueco al instante.
- Si dos clientes reservan el mismo hueco a la vez, Postgres rechaza el segundo; la app le ofrece los huecos más cercanos.

### Aislamiento entre salones (RLS)
```sql
create schema if not exists app;

create function app.has_role(p_salon uuid, p_roles text[] default null)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.salon_id = p_salon
      and m.user_id = (select auth.uid())
      and (p_roles is null or m.role = any (p_roles))
  );
$$;

alter table public.clients enable row level security;

create policy clients_select on public.clients
  for select to authenticated
  using (app.has_role(salon_id));

create policy clients_write on public.clients
  for all to authenticated
  using (app.has_role(salon_id, array['owner','reception']))
  with check (app.has_role(salon_id, array['owner','reception']));
```
Cada tabla tiene políticas equivalentes y un test pgTAP que comprueba que un usuario del salón A no puede leer ni escribir nada del salón B.

## 4. Flujos críticos

### Reserva pública
1. La página `/s/<enlace>` calcula los huecos en el servidor al pintarse, con `packages/core` y a partir de datos públicos del salón (servicios, horarios y ocupación sin datos personales). Cada paso va en la dirección (ADR 0009).
2. El cliente envía la reserva a una **Server Action** que valida con Zod, verifica el desafío antibots y aplica el límite de tasa.
3. La Server Action llama a la función `public.book_appointment(...)`. Esa función **no es ejecutable por `anon`**: solo la invoca el servidor, con credenciales que nunca llegan al navegador.
4. La función crea cliente, cita y tramos en una transacción; la restricción de exclusión garantiza que no haya solape.
5. Se genera un token aleatorio de 256 bits, se guarda su hash y se encola el email de confirmación con el `.ics`.

### Gestión de cita sin cuenta
La reserva genera un token aleatorio de 256 bits y guarda solo su SHA-256 en `appointments.manage_token_hash`. Después de reservar, el cliente llega a `/cita/<token>`, que hace de confirmación; el email lleva el mismo enlace. El servidor busca la cita por el hash. Hasta la antelación mínima permite cancelar (`public.cancel_appointment_by_token`) o cambiar de hora con el mismo servicio y profesional (`public.reschedule_appointment_by_token`, en una transacción con la misma restricción de exclusión). Las dos funciones solo las ejecuta `service_role`. Cuando la cita está cancelada o ya pasó, el enlace solo la muestra. La página del enlace, el correo y el `.ics` solo usan los datos de contacto de la propia cita, nunca los de la ficha del cliente (ADR 0019).

### Citas desde la agenda
El salón apunta, mueve y cancela citas desde la agenda (RF-21, RF-28) con `public.create_manual_appointment`, `public.move_appointment` y `public.cancel_appointment`. Estas funciones sí las ejecuta `authenticated`, con la sesión de la persona, porque el permiso se comprueba dentro con `app.can_manage_agenda`: propietario (con la MFA si la tiene activada) y recepción gestionan todo el salón, y un profesional solo su agenda (`staff.user_id`). Los huecos salen del mismo motor que la reserva, sin antelación mínima y también para servicios que no se reservan online. El solape lo impide la misma restricción de exclusión (error `23P01`).

### Notificaciones
Hoy (RF-34): al reservar, cambiar o cancelar, la Server Action programa el correo al cliente con `after()`. Va en el idioma de la reserva y con el `.ics` (mismo UID, SEQUENCE creciente). Se envía con Resend, o con Mailpit en local y en la CI. Sin proveedor, no se envía nada.

Objetivo (patrón outbox): la transacción de la cita inserta en `notification_outbox`; un proceso programado envía y reintenta. Si el proveedor de email falla, la reserva no se pierde.

## 5. Seguridad aplicada
| Área | Decisión |
|---|---|
| Autenticación | Supabase Auth: enlace mágico (10 min, un solo uso) + MFA TOTP para propietarios desde la iteración 1, aplazable hasta que se activa (ADR 0007). Passkeys detrás de una bandera, porque en Supabase siguen en fase experimental (ADR 0002) |
| Sesión web | Cookies HttpOnly, Secure, SameSite=Lax mediante `@supabase/ssr` |
| Sesión móvil | Tokens en `expo-secure-store` (Keychain/Keystore), nunca en AsyncStorage |
| Antibots | Prueba de trabajo propia con el esquema de ALTCHA, sin terceros ni rompecabezas (ADR 0009) |
| Límite de tasa | Por IP y por salón en reserva, login y envío de emails |
| Cabeceras | CSP con nonces, HSTS, Referrer-Policy, Permissions-Policy, frame-ancestors 'none'. El e2e `csp-consola.spec.ts` falla ante cualquier error de CSP en consola; ignora solo los que citan `vercel.live` (barra de Vercel en previews, ADR 0041) |
| Secretos | Variables de entorno del proveedor; `.env.example` sin valores; escaneo de secretos con push protection |
| Dependencias | Lockfile, Dependabot, CodeQL; parches de seguridad de Next.js aplicados en cuanto salen (publica versiones de seguridad programadas) |
| Datos | Región UE en todo: Supabase en Frankfurt, funciones de Vercel en `fra1`, email, errores y analítica con región UE y DPA |

## 6. Servicios externos
| Necesidad | Opción recomendada | Nota |
|---|---|---|
| Base de datos, auth, storage | Supabase | Free para desarrollo; Pro en producción |
| Hosting web | Vercel | Hobby solo para desarrollo: su plan gratuito no permite uso comercial |
| Builds móviles | EAS (Expo) | El plan gratuito basta para empezar |
| Email transaccional | Proveedor con región UE y DPA (decidir en iteración 3) | SPF, DKIM y DMARC en el dominio |
| Errores | Sentry con región UE | Depurando datos personales |
| Analítica | Sin cookies, alojada en UE (Plausible o Umami) | Sin banner de cookies |
| Pagos (Fase 2) | Stripe | — |

## 7. Entornos
| Entorno | Base de datos | Web | Uso |
|---|---|---|---|
| Local | Supabase local (Docker) | `pnpm dev` | Desarrollo diario |
| Preview | Proyecto Supabase de staging | Despliegue por PR | Revisión de cambios |
| Producción | Proyecto Supabase de producción | Dominio principal | Salones reales |

Las migraciones solo se aplican a producción desde CI tras merge en `main`.

## 8. Costes estimados
| Concepto | Desarrollo | Lanzamiento comercial |
|---|---|---|
| Supabase | 0 $ | 25 $/mes + cómputo |
| Vercel | 0 $ (Hobby, no comercial) | 20 $/usuario/mes |
| EAS (Expo) | 0 $ | 0-19 $/mes |
| Google Play | — | 25 $ pago único |
| Apple Developer Program | — | Cuota anual (verificar importe al darse de alta) |
| Dominio, email, Sentry, analítica | ~1 €/mes (dominio) | ~10-30 €/mes, estimación |
| **Total aproximado** | **≈ 0 €/mes** | **≈ 70-100 €/mes + cuota Apple** (estimación) |

## 9. Plan de iteraciones
| Iteración | Resultado verificable |
|---|---|
| 0 · Cimientos | Monorepo, CI en verde, Supabase local, login con enlace mágico, despliegue de preview |
| 1 · Salón | Asistente, servicios con fases, equipo, horarios, RLS con tests |
| 2 · Motor de huecos | `packages/core` con tests de propiedades (cambio de hora, fases, combinados) |
| 3 · Reserva pública | Página del salón, flujo completo, emails con `.ics`, gestión de cita |
| 4 · Agenda | Vista día/semana, modo silla web, aviso de retraso, walk-in |
| 5 · Endurecimiento | Seguridad (ASVS L2), accesibilidad, textos legales, exportación/importación |
| 6 · Beta privada | 3 salones reales durante 4 semanas |
| 7 · App del salón (Fase 1b) | Expo: login, modo silla, push, agenda sin conexión; TestFlight y test cerrado de Google Play |
