# ADR 0011 · El castellano por defecto y menús de navegación

Fecha: 2026-11-29 · Estado: aceptada · Actualiza: ADR 0002 · Requisitos: RF-50, RF-52, RNF-60, RNF-62

## Contexto
- Al entrar en la web sin prefijo de idioma, `next-intl` miraba la cabecera `Accept-Language` del navegador y la cookie `NEXT_LOCALE`, y redirigía al idioma detectado. Con un navegador en inglés, Jordi entraba en `/en/` aunque Cortame se hace para salones de España.
- Los idiomas eran una fila de enlaces muy visible encima de cada página.
- No había menú: para moverse por el panel había que volver a la página del salón.

## Decisión

### Idioma
- `localeDetection: false` en `apps/web/i18n/routing.ts`. Según la documentación de next-intl (https://next-intl.dev/docs/routing/configuration#locale-detection), así ni `Accept-Language` ni la cookie deciden el idioma: lo decide solo la URL.
- Una URL sin prefijo siempre es castellano. El resto de idiomas siguen con su prefijo (`/ca`, `/en`, `/de`, `/ar`), como en el ADR 0002. Un enlace compartido en catalán se abre en catalán.
- Los enlaces internos y las redirecciones del servidor mantienen el prefijo del idioma elegido, y el enlace mágico ya viaja con el idioma (`/auth/confirm?locale=`).
- El selector pasa a ser un desplegable discreto arriba a la derecha (`components/language-switcher.tsx`). Es un `<details>` con enlaces, así que funciona sin JavaScript. Con JavaScript se cierra con Escape y al pulsar fuera (patrón de divulgación de WAI-ARIA APG).

### Navegación
- **Cabecera (todas las páginas):** la marca a la izquierda, que lleva a la portada, y a la derecha el idioma. Con sesión, también "Mis salones", "Administración de la plataforma" (solo para administración) y "Cerrar sesión". Este menú es solo para moverse: cada página sigue llamando a su guard.
- **Dentro de un salón:** `panel/salones/[salonId]/layout.tsx` añade el menú de secciones: Inicio, Agenda, Próximas citas, Servicios, Equipo y Horario. En escritorio es una columna lateral y en el móvil una fila de pestañas que se desliza con el dedo. La sección actual se marca con `aria-current="page"`.
- **Reserva pública:** solo la cabecera. El cliente sigue el flujo paso a paso, sin menús que le distraigan (premisa de sencillez, `01-producto.md` §3).

### Controles del navegador en modo oscuro
`:root { color-scheme: light dark; }` en `globals.css`, y los `<select>` y sus opciones usan `--color-fondo` y `--color-texto`. Antes, en modo oscuro, las opciones salían con fondo blanco y texto claro, casi invisibles.

## Consecuencias
- La cookie `NEXT_LOCALE` ya no cambia el idioma al volver a la URL sin prefijo. Quien elige otro idioma lo mantiene mientras navega, porque los enlaces llevan el prefijo.
- Si más adelante se quiere recordar el idioma entre visitas, habrá que hacerlo con la cuenta de la persona, no con la detección del navegador.
