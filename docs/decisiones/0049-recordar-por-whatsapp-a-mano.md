# 0049 · Recordar las citas de mañana por WhatsApp, a mano

Estado: aceptada · Fecha: 2026-12-14 · Requisitos: RF-46 (nuevo), RF-35, RF-45, RNF de privacidad

## Contexto
Los recordatorios automáticos por WhatsApp necesitan la API de pago de Meta (RF-45, fase 2). Mientras tanto, el salón puede mandar el recordatorio él mismo desde su WhatsApp, sin coste y sin que Cortame envíe nada.

## Decisiones
1. **Apartado «Recordar las citas de mañana» en el Inicio del panel**, solo si hay citas de mañana activas, con móvil y de los profesionales que la persona gestiona (mismo criterio que «Hoy»). Cada fila tiene «Recordar por WhatsApp».
2. **«Clic para chatear» de WhatsApp** (`https://wa.me/<número E.164 sin +>?text=…`): el texto sale de `packages/i18n` (`reminders.message`) en el idioma del salón e incluye salón, día, hora, servicio, profesional y el enlace para cambiar o cancelar. Cortame no envía nada ni usa la API de WhatsApp.
3. **Enlace de gestión nuevo en cada pulsación.** El servidor crea un token de 256 bits, guarda solo su SHA-256 en `appointments.manage_token_hash` (como RF-35) y nunca recupera uno anterior. Consecuencia aceptada: **el enlace del email de confirmación de esa cita deja de valer** y lo sustituye el del WhatsApp. El enlace sigue la vida de la cita: la función solo actúa sobre citas activas que no han terminado.
4. **«Recordado»**: columna nueva `appointments.reminded_at`. La escribe solo `public.mark_appointment_reminded` (`security definer`, `search_path = ''`, mismos permisos que mover o cancelar, `app.can_manage_agenda`). Una cita recordada enseña «Recordado» en lugar del botón. La RLS de `appointments` no cambia (solo lectura para miembros).
5. **Sin datos personales en logs ni analítica.** Los errores del servidor no llevan nombres ni teléfonos.
6. Limitación conocida: sin JavaScript, la redirección a un sitio externo la bloquea `form-action 'self'` de la CSP; con JavaScript (el caso normal) funciona.

## Consecuencias
Sin servicios de pago ni dependencias nuevas. Cuando haya recordatorios automáticos (RF-45), este apartado puede quedarse para quien prefiera mandarlos a mano.
