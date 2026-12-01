# ADR 0019 · Cada cita guarda sus datos de contacto

Fecha: 2026-12-01 · Estado: aceptada · Relacionada: ADR 0009 · Requisitos: RF-24, RF-33, RF-34, RF-35, RNF-41 · RGPD art. 5.1.f y 25

## Contexto
El móvil identifica al cliente dentro del salón (`clients_phone_per_salon_key`, RF-24). Al reservar (`public.book_appointment`) o al apuntar una cita a mano (`public.create_manual_appointment`), si ya había una ficha con ese móvil, la cita se enlazaba con ella y el nombre y el email escritos se descartaban.

El correo de confirmación (RF-34) salía al email de la ficha, y la página `/cita/<token>` (RF-35) leía el nombre de la ficha. Por eso, quien reservaba con el móvil de otra persona hacía que a esa persona le llegara un correo con los datos de la cita, y podía ver el nombre con que el salón la tenía guardada. Es un fallo de confidencialidad (RGPD art. 5.1.f) y de protección de datos desde el diseño (art. 25).

## Decisión
- **La cita sigue siendo del cliente de ese móvil** dentro del salón. Así el historial y las ausencias (RF-24) siguen juntos.
- **Los datos de contacto de cada reserva van en la propia cita**: `appointments.contact_name` (obligatorio) y `appointments.contact_email` (opcional), con las mismas reglas que en `clients`. Se guardan sin espacios a los lados y el email en minúsculas.
- **Solo esos datos se usan para la cita**: el correo de confirmación, cambio y cancelación, el `.ics` y la página del enlace de gestión. El servidor ya no lee `clients` en esas rutas. Un correo nunca va a una dirección que no haya escrito quien hizo la cita (el cliente al reservar o el salón al apuntarla).
- **La ficha solo la cambia el salón.** Ni la reserva pública ni la cita apuntada a mano reescriben una ficha que ya existe. Si la ficha no existe, se crea con los datos de esa primera cita, como antes. La edición de la ficha llegará con RF-24 (fichas de cliente).
- **La agenda y la lista de citas del salón** muestran el nombre de cada cita y el móvil de la ficha, que es el mismo.
- **Citas que ya existían.** `contact_name` se rellena con el nombre de su ficha, que es lo que ya se mostraba. `contact_email` solo se rellena en la primera cita de cada ficha, porque la ficha se creó con los datos de esa cita. En las demás no se sabe qué email se escribió, así que queda vacío y no se les envía correo.

## Alternativas descartadas
- **Actualizar la ficha con los datos de la última reserva.** Cualquiera podría reescribir el nombre o el email de otra persona solo con saber su móvil.
- **Una ficha nueva por cada combinación de móvil y email.** Rompe la idea de que el móvil identifica al cliente en el salón, y parte el historial y el recuento de ausencias.
- **Verificar el móvil con un SMS antes de reservar.** Es de pago y añade un paso a la reserva (docs/06). Se puede valorar más adelante.

## Consecuencias
- Si alguien reserva con el móvil de otra persona, el salón ve la cita en la ficha de ese móvil, pero con el nombre que se dio en la reserva. Así puede detectar la diferencia y llamar.
- La página pública nunca revela datos de una ficha: ni nombre ni email.
- Los recordatorios (RF-40) y cualquier correo futuro sobre una cita deben usar `contact_email`, nunca `clients.email`.
- Las citas que el salón crea sin pasar por estas funciones (hoy, solo la demo) toman el nombre de su ficha si no traen uno, con el disparador `app.default_appointment_contact`. Una reserva online sin nombre se rechaza, y el email nunca se copia de la ficha.
