# ADR 0025 · Reservar con móvil o con email: basta uno

Fecha: 2026-12-01 · Estado: aceptada · Relacionada: ADR 0019 · Requisitos: RF-24, RF-33, RF-34, RF-35, RF-21 · RGPD art. 5.1.c (minimización) y 25

## Contexto
Hasta ahora la reserva pública pedía móvil **y** email. Mucha gente no tiene correo o no quiere darlo, y otra no quiere dar el móvil. Pedir los dos datos obligatoriamente va contra la premisa de sencillez (`docs/01-producto.md` §3) y contra la minimización de datos del RGPD (art. 5.1.c): el salón solo necesita un medio para contactar.

La ficha del cliente se identificaba por el móvil (`clients_phone_per_salon_key`) y el correo de confirmación, el enlace de gestión y los recordatorios dependen del email o del móvil según el caso.

## Decisión
- **Hace falta al menos uno de los dos: móvil o email.** El otro es opcional. Aplica a la reserva pública (una o varios servicios) y a «Apuntar cita» de la agenda. Se valida en el servidor con los esquemas de `packages/core` (el error va a `contact`) y se repite en Postgres (`22023`).
- **El móvil, si se da, se guarda en formato E.164** (`+34600112233`) y el email en minúsculas. Un dato mal escrito falla aunque el otro sea válido.
- **La ficha admite solo móvil o solo email**: `clients.phone` pasa a ser opcional y `clients_has_contact` obliga a tener uno de los dos.
  - Con móvil, la ficha se identifica por el móvil, como antes.
  - Sin móvil, se identifica por `(salón, email)` mediante un índice único parcial (`where phone is null`). Una persona que reserva dos veces solo con su email sigue en una ficha.
  - Un email solo **nunca se engancha a una ficha que tiene móvil**: así dar el correo de otra persona no mezcla sus citas con las de esa ficha (misma idea que el ADR 0019). Si son la misma persona, el salón une las fichas y la que se queda hereda el móvil.
- **Una sola función para buscar o crear la ficha** (`app.find_or_create_client`), usada por `book_appointment`, `book_combo` y `create_manual_appointment`, que repetían el mismo bloque.
- **Cómo gestiona la cita quien no da email**: la confirmación ya es la página del enlace de gestión (`/cita/<token>`). Si no hay email, esa página avisa de que no se enviará nada, de que el enlace es la única forma de cambiar o cancelar la cita desde ahí, y ofrece «Copiar el enlace de mi cita». Es gratis y no depende del dominio. Si lo pierde, puede llamar al salón.
- **El correo de confirmación solo sale si hay email** (ya era así: se lee `appointments.contact_email`). Sin email no se envía nada.

## Alternativas descartadas
- **Obligar siempre al móvil y dejar el email opcional.** No resuelve a quien no quiere dar el móvil, y el móvil sin verificar tampoco permite enviar nada hoy.
- **Verificar el móvil con un SMS.** De pago y añade un paso (docs/06).
- **Enganchar el email solo a la ficha con móvil que lo tenga.** Mezclaría a dos personas que comparten correo (una familia).
- **Una ficha nueva sin identificar por email** (una por cita). Rompe el historial y el recuento de ausencias.

## Consecuencias
- El salón puede tener fichas sin móvil: no se les puede llamar ni enviar WhatsApp/SMS (el aviso de retraso, RF-27, ya omitía los botones cuando no hay móvil).
- Los recordatorios automáticos por SMS o WhatsApp (de pago, dependen del dominio y del prompt 4) solo llegarán a quien dio móvil, y los de correo a quien dio email.
- Quien reserva con móvil y sin email depende de guardar el enlace. Mejora futura: botón «Añadir al calendario» en la confirmación y envío por SMS/WhatsApp cuando haya servicio de pago.
- La importación CSV (RF-63) sigue exigiendo el móvil de cada cliente, porque las agendas de origen lo traen. La exportación deja el móvil vacío en las fichas que no lo tienen; esa fila no se podrá reimportar tal cual.
