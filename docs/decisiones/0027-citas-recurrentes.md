# ADR 0027 · Citas recurrentes (series)

Fecha: 2026-12-02 · Estado: aceptada · Relacionada: ADR 0024, ADR 0025 · Requisitos: RF-29, RF-21, RF-05

## Contexto
Los clientes fijos (el corte cada 4 semanas, el tinte cada 6) llaman siempre para lo mismo. El salón necesita apuntar varias citas a la vez sin repetir el formulario, sin saltarse el anti-solape ni los cierres, y poder cancelarlas juntas o por separado.

## Decisión
- **Una serie es un grupo de citas normales.** Tabla `appointment_series` (cliente, servicio, profesional y cada cuántas semanas) y columna `appointments.series_id`. Cada cita sigue siendo una cita completa: se mueve, se cancela y se marca como cualquier otra. Si se borra una serie, sus citas no se borran (`on delete set null`).
- **Las fechas se calculan en TypeScript (`seriesOccurrences`, `packages/core`) con Temporal en la zona del salón.** Sumar semanas con `ZonedDateTime.add` mantiene la hora del reloj al cruzar el cambio de hora (la cita de las 10:00 sigue a las 10:00 en marzo y octubre) en vez de sumar 7×24 h.
- **Nunca se fuerza una fecha.** El servidor comprueba con el motor de huecos (`getAvailability`, que ya respeta horario, cierres y festivos, ausencias y otras citas) qué fechas están libres y solo envía esas a Postgres. Postgres repite la garantía: `create_appointment_series` crea cada cita con `create_manual_appointment` en una subtransacción y, si la restricción de exclusión salta (carrera con otra reserva), esa fecha se anota como conflicto y la serie continúa.
- **Los conflictos no se guardan.** Viajan como instantes ISO en la URL de la página de resultado (`?c=…`, validados y acotados a 52) y cada uno enlaza a «Elegir otra hora» en ese día. No contienen datos personales.
- **La serie se crea al conseguir la primera cita**: si ninguna fecha está libre no queda una serie vacía.
- **Límites**: de 2 a 52 citas; cada 1, 2, 3, 4, 6 u 8 semanas; hasta un número de citas, hasta un día o lo primero que ocurra.
- **Cancelar**: una cita suelta con el flujo de siempre; la serie entera con `cancel_appointment_series`, que cancela las futuras activas (cada una pasa por `cancel_appointment` y su comprobación de permisos). Las pasadas no cambian. Cada cliente con email recibe sus avisos.
- **Seguridad**: RLS en `appointment_series` (lectura para quien tenga rol en el salón, sin escritura directa); las funciones comprueban `app.can_manage_agenda` y usan `set search_path = ''`.

## Alternativas descartadas
- **Un campo de regla («cada martes») que genere citas bajo demanda.** Más complejo y esconde citas que el cliente y el salón no ven en la agenda.
- **Sumar días en SQL (`+ interval '7 days'`).** Rompe la hora con el cambio de horario sobre `timestamptz`.
- **Forzar las fechas ocupadas o mover solas a otra hora.** Decide por el salón y puede dejar al cliente con una hora que no le va.

## Consecuencias
- La serie solo se crea desde «Apuntar cita» de la agenda, no desde la reserva pública.
- Mover una cita de una serie la mantiene en la serie; no se recalculan las demás.
