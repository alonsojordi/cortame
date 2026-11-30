# Cortame

Agenda y reservas online para peluquerías y barberías de 1-5 personas en España. Sin comisión sobre los clientes propios del salón. Castellano y catalán.

Documentación (léela cuando la tarea lo requiera; no la cargues entera por defecto):
- Producto: `docs/01-producto.md`
- Requisitos con IDs (RF-xx, RNF-xx): `docs/02-requisitos.md`
- Arquitectura y modelo de datos: `docs/03-arquitectura.md`
- Diseño, tokens y lista anti-plantilla: `docs/05-diseno.md`
- Limitaciones de planes gratuitos y mejoras futuras: `docs/06-limitaciones-y-mejoras.md` (no se contratan planes de pago por ahora; anota ahí lo que los requiera)
- Decisiones: `docs/decisiones/`

## Stack
- Monorepo pnpm + Turborepo. Node LTS activa.
- `apps/web`: Next.js 16, App Router, Server Actions. `apps/mobile`: Expo + Expo Router (Fase 1b).
- `packages/core` (lógica pura y Zod), `packages/db`, `packages/i18n`, `packages/tokens`, `packages/email` (correos de Auth, ADR 0004).
- Supabase: Postgres, Auth, Storage. Región UE.

## Comandos
- Instalar: `pnpm install`
- Desarrollo: `pnpm dev` (requiere `pnpm db:start`)
- Base de datos local: `pnpm db:start` · reset con seed: `pnpm db:reset`
- Tipos de BD: `pnpm db:types`
- Tests: `pnpm test` · BD/RLS: `pnpm db:test` · E2E: `pnpm e2e`
- Calidad: `pnpm lint` · `pnpm typecheck` · `pnpm format`
- Antes de dar una tarea por terminada: `pnpm lint && pnpm typecheck && pnpm test && pnpm db:test && pnpm e2e` (e2e necesita `pnpm db:start` y `pnpm build`)

## Calidad (obligatorio en todo cambio)
- Ningún cambio se fusiona sin la CI en verde. La CI tiene 3 trabajos: formato, lint, tipos y tests unitarios; migraciones, RLS (pgTAP) y tipos de BD; e2e con Playwright y accesibilidad con axe (WCAG 2.2 AA).
- Cada pantalla o flujo nuevo lleva su test e2e en `apps/web/e2e/`, con análisis axe incluido, en móvil y escritorio.
- Cada fallo corregido lleva un test que lo habría detectado.
- Nunca se desactiva, salta ni relaja un test para conseguir el verde.

## Forma de trabajar
- Antes de programar algo no trivial, propone un plan breve y cita los requisitos (RF/RNF) que cubre.
- Iteraciones pequeñas que funcionen de extremo a extremo.
- GitHub Flow (ADR 0003): `main` está protegida y solo cambia por PR con la CI en verde y la revisión de Jordi. Una rama corta por tarea, que sale de `main`: `feat/<rf-id>-descripcion`, `fix/...`, `chore/...` o `docs/...` (las de Claude empiezan por `claude/`). Se fusiona con squash merge y después se borra la rama. Las versiones van con etiquetas `vX.Y.Z`.
- Commits y títulos de PR convencionales en castellano (`feat: añade asistente de alta`).
- Cada cambio de lógica lleva tests. Cada tabla nueva lleva política RLS y test pgTAP de acceso cruzado.
- Si una decisión de arquitectura cambia, crea un ADR en `docs/decisiones/`.
- Si algo del requisito es ambiguo, pregunta antes de inventar.

## Modelos y consumo (ADR 0014)
- El proyecto usa `opusplan` con esfuerzo `medium` (`.claude/settings.json`): Opus en modo plan, Sonnet al ejecutar. Para una tarea concreta que lo necesite: `/model opus`.
- Planifica en modo plan antes de cualquier cambio no trivial.
- Antes de dar una tarea por terminada, usa el subagente `verificador` en lugar de lanzar los comandos en la conversación principal.
- Si el cambio toca `supabase/migrations/`, `supabase/functions/` o `apps/web/server/{auth,booking,manage,admin}/`, pasa el subagente `revisor-seguridad` antes del PR.
- No lances más subagentes de los necesarios ni agentes en paralelo sin que Jordi lo pida.

## Seguridad (obligatorio, no negociable)
- RLS activada en toda tabla de `public`. Nunca desactivarla para "que funcione".
- La clave `service_role` y cualquier secreto solo en código de servidor (`apps/web/server/`, nunca en componentes cliente ni en `apps/mobile`).
- Variables `NEXT_PUBLIC_*` y `EXPO_PUBLIC_*` solo para valores públicos.
- Funciones `security definer` con `set search_path = ''` y nombres totalmente cualificados.
- Validar toda entrada en servidor con esquemas de `packages/core`. Nunca confiar en el cliente.
- El anti-solape vive en Postgres (restricción de exclusión), no solo en TypeScript.
- Tokens de gestión de cita: aleatorios de 256 bits; en BD solo su hash.
- Nada de datos personales en logs, errores ni analítica.
- Ningún recurso de terceros en el navegador: fuentes e iconos autoalojados.
- En móvil, tokens solo en `expo-secure-store`.
- Migraciones solo con archivos en `supabase/migrations/`. Nunca cambios manuales en remoto.
- No añadas dependencias sin justificarlo en el PR.

## Convenciones de código
- TypeScript estricto. Prohibido `any`; usa `unknown` y estrecha.
- Fechas en UTC en BD (`timestamptz`); mostrar en la zona del salón. Usa la librería de fechas definida en `packages/core`, nunca aritmética manual de horas.
- Teléfonos en formato E.164.
- Nombres de archivo en kebab-case; componentes React en PascalCase.
- Server Components por defecto; `"use client"` solo cuando haga falta interacción.
- Textos de interfaz siempre desde `packages/i18n`, nunca literales en componentes.

## Diseño (resumen; detalle en `docs/05-diseno.md`)
- Premisa principal: la app debe ser muy sencilla para propietarios, profesionales y clientes (`docs/01-producto.md` §3). Ante la duda, gana la opción más sencilla.
- Tokens de `packages/tokens`; no inventes colores ni tamaños.
- Tipografías: Barlow Condensed (horas, números) y Atkinson Hyperlegible Next (texto), autoalojadas.
- Motivo de marca: las horas de la reserva (ADR 0017). Libre = borde y texto de acento; ocupada = borde discontinuo y tachada; elegida = fondo `hueco`. Logotipo: la palabra Cortame en Barlow Condensed, sin dibujos.
- Texto en minúscula de frase. Sin etiquetas en mayúsculas, sin flechas decorativas en botones, sin degradados ni sombras genéricas, sin animaciones de aparición al hacer scroll.
- WCAG 2.2 AA: objetivos táctiles ≥ 44 px, foco visible, `prefers-reduced-motion`.
- Antes de dar por buena una pantalla, repasa la lista anti-plantilla de `docs/05-diseno.md`.
