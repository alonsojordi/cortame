# ADR 0033 · Color por profesional y semana en lista en el móvil

Fecha: 2026-12-07 · Estado: aceptada · Requisitos: RF-20, RF-11, RNF-60, RNF-62; amplía `docs/05-diseno.md` §9.5

## Contexto
Jordi revisó el panel en un móvil de 375 px (2026-12-07). La semana, con citas a la misma hora, encogía los bloques hasta cortar las horas (`13:0`), dejaba el cliente en una inicial y escondía de viernes a domingo sin pista de desplazamiento. Además, el diseño prometía un color por profesional que no existía, y las filas de «Próximas citas» no se podían pulsar.

## Decisión
- **Semana en el móvil (menos de 768 px): una lista por día**, un día debajo de otro, con la hora grande como en «Próximas citas» y cada cita como una fila de 44 px o más. En 768 px o más se mantiene la rejilla. Se renderizan las dos y el CSS oculta una; no hace falta JavaScript ni detectar el ancho en el servidor. Se descartó la rejilla de tres días con botones: no arregla las citas simultáneas.
- **Color por profesional**: paleta fija de 6 colores en `packages/tokens` (`staffColors`, variables `--color-prof-0` a `--color-prof-5`), todos con al menos 4,5:1 sobre su fondo en claro y en oscuro (comprobado en `contrast.test.ts`). Columna `staff.color` (smallint 0 a 5, `null` = automático) y función `public.save_staff_color` (security invoker, solo propietario con MFA, como `save_staff_hours`). Sin elección, `assignStaffColors` (`packages/core`) da a cada profesional activo el primer color libre por orden del equipo. El propietario lo cambia al editar al profesional.
- **El color nunca va solo** (WCAG 1.4.1): la cabecera de la columna, la fila de la lista y Equipo llevan siempre el nombre; el color es un punto y el filo de la cita.
- **«Próximas citas»**: toda la fila abre la cita (enlace extendido con `::after`); el teléfono queda como enlace aparte por encima. Se quita el bloque «Tu enlace de reservas» (está en Inicio y en Compartir).
- **Ficha de la cita**: teléfono con espacios (`formatPhone`, `packages/core`) y botón de WhatsApp (`https://wa.me/<E.164 sin +>`) solo si el número es un móvil de España (6xx y 71x–74x). De otros países no se asume nada.

## Consecuencias
- Migración `20261219000000_staff_color.sql` con test pgTAP (`staff_color.test.sql`). La RLS de `staff` no cambia.
- El enlace de WhatsApp abre una app externa por decisión de la persona; no se carga ningún recurso de terceros (RNF-24).
- Si hay más de 6 profesionales activos los colores se repiten; en un salón de 1 a 5 personas no ocurre.
