# ADR 0018 · Las horas como motivo de marca

Fecha: 2026-12-01 · Estado: aceptada · Sustituye la idea central de `docs/05-diseno.md` (v0.2) · Relacionada: ADR 0011

## Contexto
La versión 0.2 de `docs/05-diseno.md` tenía como idea central «el peine del día»: cada púa era una franja de 15 minutos y el logotipo era la palabra Cortame con una franja de peine. Jordi lo descartó (2026-11-30) porque no funcionaba como imagen de marca. En la práctica, el selector de hora ya había dejado de usar el peine (propuesta B3) porque costaba de leer.

El material de venta ya usa otro motivo: las horas tal como las ve el cliente al reservar.

## Decisión
**Se elimina** el peine en todas sus formas: la franja del logotipo, las púas del paso de la reserva, la púa animada de la confirmación, las púas de fondo de la inicial del salón y el nombre `dayComb` / `CombTooth` en `packages/core` (ahora `dayCells` / `DayCell`, mismo comportamiento).

**El motivo nuevo son las horas**, en tres estados que se distinguen por la forma y no solo por el color (WCAG 1.4.1):
- Hora libre: borde y texto del color de acento.
- Hora ocupada: borde discontinuo y texto tachado.
- Hora elegida: fondo `hueco`, con borde y texto `acero` (8,1:1).

Se usan en el selector de hora, la portada (tres horas de ejemplo), la confirmación (la hora reservada, grande) y «Hoy» (la cita de ahora).

**Se queda**: los tokens de `packages/tokens` (sin colores ni tamaños nuevos), Barlow Condensed y Atkinson Hyperlegible Next, la paleta, la «pantalla de turno» (horas grandes y condensadas) y la lista anti-plantilla.

**Logotipo**: la palabra Cortame en Barlow Condensed, sin dibujo. El icono de la app será una hora sobre el color de acento; Jordi elige entre tres opciones y hasta entonces no se generan archivos de icono.

## Por qué
- Las horas son lo que el cliente busca y lo que más veces ve; una marca hecha de ellas es información, no decoración.
- Se reutilizan los tokens y la tipografía que ya existen: no cuesta nada nuevo.
- Se quita la única animación no solicitada de la app (la púa que se rellenaba), lo que simplifica el cumplimiento de `prefers-reduced-motion`.

## Consecuencias
- Hay que revisar cada pantalla que muestre horas con la lista anti-plantilla.
- El icono de la app es la opción A (12:15 en blanco sobre `desinfectante-texto`), en `apps/web/app/icon.svg` y `apple-icon.png`; la imagen para compartir queda pendiente.
