# 0037 · Reserva pública y confirmación de la cita

Estado: aceptada · Fecha: 2026-12-08 · Requisitos: RF-30 a RF-35, RF-34, RNF-62

## Contexto
Jordi revisó la reserva en el móvil y pidió menos ruido en los pasos 2 y 3, que «Reservar lo antes
posible» no engañara y que la confirmación dijera la verdad y se pudiera guardar en el calendario.

## Decisiones
1. **Cabecera.** En los pasos 2 y 3 y en «Elige los servicios» la cabecera es de una línea (distintivo
   pequeño y nombre). La tarjeta completa (dirección, abierto o cerrado, llamar) solo está en el paso 1,
   y horario, enlaces y «Si no puedes venir» van plegados en «Más información».
2. **«Si no puedes venir»** va después del formulario del paso 3, junto al botón de reservar.
3. **Servicio marcado antes de reservar (Jordi eligió esta opción).** En el paso 1 se marca un servicio
   (círculo, `aria-current`; la URL guarda `?elegido=`), y entonces aparecen «Reservar lo antes posible»
   (con el primer hueco de ese servicio) y «Elegir día y hora». Sin servicio marcado el botón está
   desactivado y dice «Elige un servicio». Con un solo servicio ya viene marcado. Cuesta un toque más.
4. **Rejilla de horas.** Sin etiqueta de hora al principio de cada fila (repetía la primera casilla). «Mañana»
   y «Tarde» son enlaces de salto subrayados, no un control en forma de píldora.
5. **Confirmación.** El texto dice lo que se envía de verdad: con email, «Te hemos enviado un email con esta
   cita y un archivo para tu calendario»; sin email, ninguna confirmación. Aún no hay recordatorios por
   correo ni por WhatsApp en producción. Nuevo botón «Añadir al calendario»:
   `/api/cita/<token>/calendario` devuelve un .ics (mismo UID y textos que el adjunto del correo, sin datos
   del cliente). Solo para citas futuras; si no, 404 sin distinguir el motivo. El teléfono del salón se
   escribe con espacios (`formatPhone`).

## Consecuencias
- El paso 1 tiene dos toques hasta el paso 2; los e2e usan «Elegir día y hora» tras marcar el servicio.
- El selector de día del paso 2 no cambia: ya marca el día del primer hueco ofrecido.
