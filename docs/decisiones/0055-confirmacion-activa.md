# 0055 · Confirmación activa desde el enlace de la cita

Estado: aceptada · Fecha: 2026-12-30 · Requisitos: RF-43, RF-35, RF-46

## Contexto
RF-43 pide que el cliente pueda decir «voy» y que el salón lo vea. Los recordatorios automáticos (RF-40, RF-45) necesitan dominio de correo o API de pago, pero el salón ya manda el recordatorio a mano por WhatsApp con el enlace de la cita (ADR 0049). Ese enlace es el sitio natural para confirmar, sin cuenta y sin servicios nuevos.

## Decisiones
1. **Botón «Confirmo que voy»** en la página del enlace (`/cita/<token>`), solo si la cita está activa, el cliente no ha confirmado y no acaba de reservar (quien acaba de reservar ya ha dicho que va). Es el botón principal de la página; «Cambiar día u hora» y «Cancelar» pasan a secundarios mientras sale.
2. **Una columna, `appointments.confirmed_at`**, y una función `public.confirm_appointment_by_token(text)` (`security definer`, `search_path = ''`, solo `service_role`, como cancelar). No cambia el estado de la cita ni envía nada; confirmar dos veces conserva la primera hora. Citas canceladas o terminadas dan error `55000`.
2b. Si la cita cambia de hora, un disparador borra `confirmed_at`: el cliente no ha confirmado la hora nueva. El botón sale también con la cita «bloqueada» (dentro de la antelación mínima), porque ahí ya no se puede cambiar ni cancelar, pero sí confirmar.
3. **El salón lo ve** en «Recordar las citas de mañana»: donde ponía «Recordado» pone «Confirmó» si el cliente confirmó. Sin colores ni avisos nuevos, por la premisa de sencillez.
4. El texto del recordatorio por WhatsApp pasa a «Para confirmarla, cambiarla o cancelarla: {enlace}» en los cinco idiomas.
5. Mismo límite por IP que cancelar o cambiar; sin datos personales en errores ni logs. Sin dependencias nuevas.

## Pendiente (docs/06)
- «No puedo ir» desde el enlace es cancelar (ya existe). Un aviso al salón cuando alguien cancela ya sale por push.
- Marcar en la agenda del día las citas sin confirmar, y el recordatorio automático por correo (RF-40), esperan al dominio de correo.
