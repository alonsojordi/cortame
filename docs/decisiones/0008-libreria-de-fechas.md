# ADR 0008 · Librería de fechas y zonas horarias

Fecha: 2026-11-29 · Estado: propuesta · Afecta a: RF-05, RF-12, RNF-81 y la regla de negocio 6

## Contexto
Los horarios (RF-05, RF-12) y, después, el motor de huecos (RNF-81) trabajan con tres tipos de dato distintos:

- **Horas del día sin fecha.** "Abre a las 9:30" vale para todos los lunes, en verano y en invierno.
- **Días del calendario.** "Cerrado el 25 de diciembre" es un día en la hora local del salón, no un instante.
- **Instantes.** Una ausencia o una cita ocupa un tramo real de tiempo, y se guarda en UTC (`timestamptz`, regla de negocio 6).

Pasar de uno a otro exige la zona horaria IANA del salón (`Europe/Madrid`, `Atlantic/Canary`...). En España, la hora cambia el último domingo de marzo (a las 2:00 pasa a ser las 3:00) y el último domingo de octubre (a las 3:00 vuelve a ser las 2:00), según la [Directiva 2000/84/CE](https://eur-lex.europa.eu/legal-content/ES/ALL/?uri=CELEX:32000L0084) y el [Real Decreto 236/2002](https://www.boe.es/eli/es/rd/2002/03/01/236). Esos días hay una hora que no existe y otra que ocurre dos veces. `CLAUDE.md` prohíbe la aritmética manual de horas y pide una librería única en `packages/core`. Este ADR la elige.

`packages/core` se usa en el servidor de la web (Node), en el navegador y, en la Fase 1b, en la app móvil (Expo, motor Hermes).

## Opciones comparadas
Medido el 2026-11-29 con esbuild (minificado y gzip), con un ejemplo que convierte una hora local de `Europe/Madrid` a UTC.

| | Temporal (`temporal-polyfill` 1.0.8) | `date-fns` 4.4.0 + `@date-fns/tz` 1.5.0 | Luxon 3.7.2 |
|---|---|---|---|
| Qué es | El estándar del lenguaje (ECMAScript 2026). La dependencia solo hace falta donde aún no viene de serie | Funciones sobre `Date`, con un `Date` que conoce la zona (`TZDate`) | Librería con su propia API (`DateTime`) |
| Zonas IANA | Sí, con los datos de `Intl` del sistema | Sí, con `Intl` | Sí, con `Intl` |
| Tipos para cada caso | `PlainTime` (hora sin fecha), `PlainDate` (día), `ZonedDateTime`, `Instant` (UTC) | Todo es `Date` | Todo es `DateTime` |
| Hora que no existe (29-3-2026, 2:30) | 3:30, o error si se pide `reject` | 3:30 (sin opción) | 3:30 (sin opción) |
| Hora repetida (25-10-2026, 2:30) | Se elige: la primera, la segunda o error (`disambiguation`) | La segunda (sin opción) | La segunda (sin opción) |
| Inmutable | Sí | No (`Date` cambia en sitio) | Sí |
| Tamaño en el navegador | ≈ 19 kB gzip, mientras el navegador no lo traiga | ≈ 2 kB gzip (solo lo que se usa) | ≈ 22 kB gzip (no se puede recortar) |
| Mantenimiento | Estándar en [Stage 4 desde marzo de 2026](https://www.igalia.com/2026/03/13/Temporal-Reaches-Stage-4.html). El polyfill es de FullCalendar, [lo cita Igalia](https://www.igalia.com/2026/03/13/Temporal-Reaches-Stage-4.html) junto al de referencia, y su última versión es de noviembre de 2026 | Activo; última versión en mayo de 2026 | Última versión en septiembre de 2025 |
| Licencia | MIT | MIT | MIT |

Dónde viene de serie Temporal, según [Igalia](https://www.igalia.com/2026/03/13/Temporal-Reaches-Stage-4.html) (que lo implementa en los navegadores): Chrome y Edge 144, Firefox 139. Safari aún no lo tiene en su versión estable, y Hermes (Expo) tampoco. En Node, [NodeSource indica](https://nodesource.com/blog/javascript-temporal-history-nodejs-26) que viene activado desde Node 26, que es el que usa el proyecto (`.nvmrc`), y la versión LTS desde octubre de 2026 ([nodejs.org](https://nodejs.org/dist/index.json)).

## Decisión
Se usa **Temporal**, con `temporal-polyfill` como dependencia de `packages/core`.

- **Un único punto de entrada:** `packages/core/src/time.ts` importa `Temporal` del polyfill y lo exporta junto con las funciones del dominio (por ejemplo, "esta hora local de este salón, ¿qué instante UTC es?"). Ningún otro archivo importa el polyfill ni usa `Date` para calcular horas.
- **Los días de cambio de hora se resuelven a propósito**, no por casualidad:
  - Una hora de apertura que no existe (2:30 del último domingo de marzo) se mueve a la siguiente que sí existe (`compatible`). Un salón no abre a esa hora, pero así el cálculo nunca falla.
  - Una hora repetida (2:30 del último domingo de octubre) toma la primera vez que ocurre (`earlier`).
  - Los tests unitarios cubren los dos días en `Europe/Madrid` con fechas de 2026 y 2027.
- **En Postgres no se usa la librería.** Las tablas guardan horas (`time`), días (`date`) e instantes (`timestamptz`), y Postgres tiene sus propios datos de zonas.

### Por qué Temporal
1. Sus tipos coinciden con los tres datos del dominio. Con `Date` (date-fns) o un único `DateTime` (Luxon), es fácil mezclar "las 9:30" con "un instante concreto", que es justo el error que provoca citas una hora desplazadas.
2. Es la única opción que deja elegir y probar qué pasa con la hora repetida de octubre.
3. Es el estándar: cuando Safari y Hermes lo traigan, se quita el polyfill cambiando un solo archivo, sin reescribir nada.

### Coste aceptado
- ≈ 19 kB gzip en el navegador mientras haga falta el polyfill. El cálculo de huecos se hace en el servidor (`03-arquitectura.md` §4), así que el navegador solo lo carga en las pantallas que lo necesiten. Se vigila con el presupuesto de rendimiento (RNF-83).
- Una dependencia nueva (con dos pequeñas dependencias propias, `temporal-spec` y `temporal-utils`). La versión se fija exacta en `package.json`.

## Alternativas descartadas
- **date-fns + @date-fns/tz.** La más ligera, pero hereda los problemas de `Date`: es mutable, los meses empiezan en 0 y no deja decidir qué hacer con la hora repetida de octubre.
- **Luxon.** Correcta y madura, pero pesa más que el polyfill, no se puede recortar, su API se quedará como algo propio cuando Temporal sea universal y su ritmo de versiones ha bajado.
- **Day.js** (con su complemento de zonas). No se compara a fondo: las zonas van en un complemento aparte y también se basa en `Date`.

## Consecuencias
- `packages/core` añade `temporal-polyfill` (justificado en el PR de horarios).
- Si Safari estable y Hermes incluyen Temporal, se revisa este ADR para quitar el polyfill.
