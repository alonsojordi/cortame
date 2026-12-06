# ADR 0032 · Botón de modo claro y oscuro, claro por defecto

Fecha: 2026-12-06 · Estado: aceptada · Requisitos: RNF-54, RNF-60; amplía ADR 0018 y `docs/05-diseno.md`

## Contexto
La web seguía el modo del sistema (`prefers-color-scheme`), así que a muchas personas les salía oscura. Jordi pidió (2026-12-06) que por defecto salga el claro para todo el mundo y que quien quiera el oscuro lo cambie con un botón. Encaja con su decisión del 2026-12-03 de un diseño claro, limpio y minimalista.

## Decisión
- **Claro por defecto**, también si el sistema está en oscuro. El oscuro solo se activa con la elección de la persona.
- **Botón «Modo oscuro» / «Modo claro»** junto al selector de idioma, en la cabecera de todas las zonas (cliente, panel y admin). El texto dice a qué modo se cambia; es un `<button>` de 44 px, con foco visible, traducido a los cinco idiomas.
- **Cookie `cortame_tema`** (`dark`; sin cookie es claro), propia, `SameSite=Lax`, 1 año, que solo se crea al pulsar el botón. El servidor la lee en el layout y pinta `<html data-theme>` en la primera respuesta, así que no hay parpadeo y no depende de JavaScript para mostrar el modo elegido. Las variables oscuras viven bajo `:root[data-theme="dark"]` (`packages/tokens`).
- **Sin banner**: es una cookie de personalización de la interfaz que elige el propio usuario, que la guía de la AEPD sobre cookies (2024) deja fuera del consentimiento previo del art. 22.2 LSSI-CE. Se añade a la política de cookies (es y ca). Quien solo mira o reserva sigue sin recibir ninguna cookie.

## Alternativas descartadas
- `localStorage`: no llega al servidor, provoca parpadeo y la política de cookies dice que no se usa.
- Seguir el sistema por defecto: es lo que daba la web oscura a quien no lo había elegido.
- Una tercera opción «automático»: más complejidad para la persona; se puede añadir si hace falta.

## Consecuencias
- Los e2e que probaban el oscuro con `emulateMedia` ahora eligen el modo con la cookie (`chooseDarkMode`).
- Los correos no cambian (su modo oscuro depende del cliente de correo).
