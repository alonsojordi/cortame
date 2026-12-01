# ADR 0024 · Fases reales en la agenda y antelación de reserva por salón

Fecha: 2026-12-01 · Estado: aceptada · Relacionada: ADR 0008 (zonas horarias), ADR 0010 (agenda y anti-solape), ADR 0019 (contacto de la cita) · Requisitos: RF-11, RF-13, RF-14, RF-22, RF-32, RF-35, RF-36, RF-37 (los servicios combinados, RF-15, llegan en el PR siguiente del prompt 10)

## Contexto
El servicio por fases (aplicación, exposición, acabado) ya se definía (RF-14), pero el motor trataba la cita como un bloque: guardaba un único tramo `active` por toda la duración y el profesional quedaba ocupado también mientras el tinte hacía efecto. Es justo lo que diferencia a Cortame de una agenda genérica: durante la exposición el profesional puede atender a otra persona. Además, la antelación mínima (1 hora) y máxima (60 días) estaban fijas en el código (RF-36).

## Decisión

**Una cita guarda un tramo por fase.** `appointment_segments` ya tenía `kind` (`active` o `processing`) y una restricción de exclusión `appointment_segments_no_overlap` solo sobre los tramos `active` y bloqueantes del mismo profesional. Ahora cada fase del servicio es un tramo con su `kind`:
- Las fases `active` entran en la restricción: **ningún camino permite dos fases activas del mismo profesional a la vez**, ni siquiera con inserciones directas. Es la última barrera, como en RF-22 y RF-37.
- Las fases `processing` no entran: otra persona puede ocupar ese hueco.
- Al cancelar, el disparador de siempre pone `is_blocking = false` en todos los tramos de la cita.

**Dónde se calcula.** `app.service_blocks(salón, servicio, profesional, solo_online)` devuelve una fila por fase con su desplazamiento y su duración. Es la única fuente de verdad en Postgres: de ella salen `app.service_minutes` (de principio a fin, para `ends_at`) y `app.insert_segments` (guarda los tramos). Las cinco funciones que crean o mueven citas la usan: `book_appointment`, `reschedule_appointment_by_token`, `create_manual_appointment`, `move_appointment` e `import_data`. El motor de huecos (`packages/core`, `serviceBlocks`) aplica la misma regla en TypeScript; las dos implementaciones tienen tests con las mismas cifras.

**Reglas de los tramos** (RF-11, RF-13):
- El **ajuste del profesional** (los minutos de más o de menos de `staff_services.extra_minutes`) se suma a su fase activa más larga (la primera si empatan), sin dejarla por debajo de 5 minutos. Es la fase donde más se nota el ritmo de cada persona; repartirlo entre todas complicaría la regla sin ganar nada.
- El **margen de limpieza** se suma al final de la última fase, que siempre es activa (`save_service` obliga a que la primera y la última lo sean). Así «se aplica tras la última fase activa».
- La cita entera tiene que caber en un tramo del horario, aunque la exposición no ocupe: el cliente espera dentro del salón, así que no se ofrece un tinte cuya exposición pase del cierre.

**Motor de huecos.** `findSlots` recibe, por profesional, la duración total (para el horario) y los tramos (`blocks`). Un hueco se ofrece si ninguna fase activa choca con una ausencia o con una fase activa de otra cita. Sin `blocks` (código antiguo) todo el tiempo cuenta como ocupado.

**Antelación mínima y máxima por salón (RF-36).** Dos columnas en `salons`: `booking_min_notice_minutes` (0 a 10.080, por defecto 60) y `booking_max_days_ahead` (1 a 365, por defecto 60). El propietario las cambia en «Horario y ausencias» entre valores cerrados (sin antelación, 30 min, 1 h, 2 h, 4 h, 12 h, 1 día, 2 días; y 7, 14, 30, 60, 90, 180 o 365 días).
- La mínima se usa para reservar **y** para cambiar o cancelar desde el enlace (RF-35): quien puede reservar a una hora puede anularla hasta ese momento. Un solo valor es más sencillo para el salón.
- El motor aplica las dos. Además, `book_appointment` y `reschedule_appointment_by_token` repiten la mínima en Postgres (`too soon`, 22023). El máximo solo lo aplica el motor: las funciones solo las ejecuta el servidor con `service_role`, que recalcula el hueco justo antes de reservar.
- La agenda del salón (RF-21) sigue sin antelación mínima y con la ventana de siempre (60 días).

## Alternativas descartadas
- **Un solo tramo con «huecos»** (rangos múltiples): complicaría la restricción de exclusión y las lecturas. Un tramo por fase es lo que ya preveía el modelo.
- **Repartir el ajuste del profesional entre todas las fases activas**: más difícil de explicar y de reproducir en dos lenguajes sin ganancia práctica.
- **Dos antelaciones distintas** (para reservar y para cancelar): más ajustes para el propietario; RF-35 habla de «la antelación mínima del salón», en singular.

## Consecuencias
- Las citas creadas antes de esta migración conservan su único tramo `active` completo: siguen bloqueando todo el tiempo. Solo las nuevas liberan la exposición.
- La tira de días de la reserva muestra 14 días (`DAYS_SHOWN`): una ventana máxima mayor de 14 días todavía no se puede recorrer en pantalla. Está anotado en docs/06.
- Las demos siguen guardando un tramo activo por cita.

## Servicios combinados (RF-15)

Una reserva puede llevar de dos a cuatro servicios distintos (`appointment_items` ya tenía una fila por servicio y `position`).

**Reglas.**
- Cada servicio es una forma rígida: sus fases van seguidas, sin esperas.
- El cliente solo puede recibir una fase activa a la vez: las fases activas de todos los servicios no se cruzan, pero sí pueden caer dentro de la exposición de otro (el corte se hace mientras el tinte hace efecto).
- Cada profesional que participa tiene que tener su tramo (de su primera a su última fase) dentro de uno de sus turnos, y sus fases activas libres de ausencias y de otras citas. Con dos profesionales, cada uno hace su parte con su propia duración (RF-11).

**Dónde se calcula.** El orden y el reparto los calcula `packages/core/src/slots/combo.ts` (`placeCombo`, `comboAssignments`, `findComboSlots`): se prueban todos los órdenes (hasta 4! = 24), cada servicio se coloca en el primer desfase de 5 minutos donde no choca, y se queda el que termina antes (con empate, el orden en que el cliente eligió). Con «me da igual» se prueban las combinaciones de profesionales (hasta 24), preferidas las que usan a menos personas. Es un cálculo en TypeScript porque el orden óptimo es un problema de colocación, no de integridad.

**Qué garantiza Postgres.** `public.book_combo` (solo `service_role`) recibe una lista de intentos (cada uno: servicio, profesional y desfase en minutos) y **no se fía del cálculo**: vuelve a sacar los tramos con `app.service_blocks`, exige desfase 0 para el primero, servicios distintos y reservables online, que cada profesional haga su servicio, y que las fases activas de distintos servicios no se solapen (`22023`). Después inserta un `appointment_items` y los tramos de cada servicio con `app.insert_segments`; la restricción de exclusión sigue impidiendo dos fases activas del mismo profesional (`23P01`, y se prueba el siguiente intento, como `book_appointment`).

**Cambiar la hora de una cita combinada: no por ahora.** `reschedule_appointment_by_token`, `move_appointment` y `create_manual_appointment` solo conocen el primer servicio: moverían una cita combinada a medias. Un disparador (`appointments_block_combo_move`) rechaza cualquier cambio de `starts_at` en una cita con más de un servicio (`55000`), y la web no ofrece cambiar ni mover: el cliente la cancela y reserva de nuevo, o llama al salón; la agenda lo explica. Se anota en docs/06.

**Interfaz.** Desde el listado de servicios, «Reservar más de un servicio» abre un formulario GET con casillas (sin JavaScript); el resto del flujo es el de siempre, con `?servicios=a,b` en la dirección. El resumen enseña la duración y el precio totales antes de confirmar. Donde antes se enseñaba «el servicio» de la cita (correo, avisos, agenda, enlace de gestión) se enseñan todos unidos con « + ».

## Alternativas descartadas (servicios combinados)
- **Calcular el orden en SQL**: duplicaría el motor y complicaría las pruebas; el servidor es de confianza y Postgres valida el resultado.
- **Un servicio «virtual» combinado**: el salón tendría que crear todas las combinaciones, contra la premisa de sencillez.
