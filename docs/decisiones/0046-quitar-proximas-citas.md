# 0046. Quitar «Próximas citas» del panel

- Estado: aceptada (Jordi, 2026-12-09)

## Contexto
«Agenda» y «Próximas citas» enseñaban casi lo mismo: las citas del salón por orden de fecha. Dos sitios para lo mismo confunde y va contra la premisa de sencillez (`docs/01-producto.md` §3).

## Decisión
- Se elimina la pantalla `/panel/salones/[salonId]/citas` y su entrada del menú. Para ver citas queda la Agenda (día y semana), que ya está en el menú y en el Inicio («Agenda»).
- Se borran su consulta (`listUpcomingAppointments`) y sus textos en los cinco idiomas.
- El teléfono sigue a un toque: se abre la cita desde la agenda y allí están «Llamar» y WhatsApp.
- Sustituye a las partes de los ADR 0011 y 0033 que hablaban de esa pantalla.

## Consecuencias
Un enlace antiguo a `/citas` dará 404 (la pantalla solo se enlazaba desde el menú del panel).
