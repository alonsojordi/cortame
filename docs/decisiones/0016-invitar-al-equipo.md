# ADR 0016 · Invitar al equipo por email y quitar el acceso al momento

Fecha: 2026-11-30 · Estado: aceptada · Relacionada: ADR 0002, 0007, 0015 · Requisitos: RF-04, RF-06, RNF-01, RNF-10, RNF-11 · RGPD art. 5.1.c y 32

## Contexto
Cada profesional del salón debe poder entrar con su propia cuenta y ver su agenda (RF-04). El rol `staff`, la ficha `staff.user_id` y `app.can_manage_agenda` ya existían, pero faltaba la forma de unir una cuenta con una ficha: el dueño no tenía cómo dar acceso a su equipo ni cómo quitarlo (RF-06).

Desde el ADR 0015, quien trabaja en una peluquería puede entrar con enlace mágico o con correo y contraseña (y más adelante con Google). La invitación tiene que funcionar con cualquiera de esas formas.

## Decisión
- **El dueño invita desde la ficha del profesional** escribiendo su email. Se guarda en `public.staff_invitations` (en minúsculas) y se le envía un correo en el idioma del salón con un enlace a `/entrar`. Hay como mucho una invitación pendiente por ficha: invitar otra vez sustituye la anterior. Caduca a los 7 días.
- **Sin token en el enlace.** La prueba es el email verificado de la sesión: quien entra en Cortame con ese email ve la invitación en su panel y pulsa "Aceptar".
  - Supabase Auth solo da sesión cuando el email está confirmado, y aun así `app.my_verified_email()` comprueba `auth.users.email_confirmed_at`.
  - Así funciona igual con el enlace mágico, con contraseña o con Google, y no hay un secreto más que guardar, caducar o filtrar. Reenviar el correo a otra persona no le sirve de nada.
- **Aceptar es todo o nada** (`public.accept_staff_invitation`): crea la membership con rol `staff`, enlaza la ficha (`staff.user_id`) y borra la invitación en la misma transacción. Si la invitación no existe, es de otro email o ha caducado, la respuesta es la misma, para no revelar nada.
- **Límite de envíos y fechas fijas.** Un disparador fija `created_at` y `expires_at` (nadie crea una invitación que no caduca) y cuenta las invitaciones de cada salón: como mucho 20 al día. El correo sale desde Cortame con textos que escribe el dueño, y así no sirve para enviar correo masivo. Al crear una invitación se borran las caducadas.
- **Quitar el acceso al momento** (`public.revoke_staff_access`): borra la membership `staff`, desenlaza la ficha y anula la invitación pendiente. Como la RLS de todas las tablas se basa en `memberships`, el acceso desaparece en la siguiente petición. Si la ficha está enlazada a un owner o a recepción, da error y no toca nada. Bloquea la ficha antes que la invitación, en el mismo orden que al aceptar, para que hacer las dos cosas a la vez no acabe en un bloqueo mutuo.
- **Permisos.** Solo el owner (con la MFA si la tiene, ADR 0007) ve, crea y borra las invitaciones de su salón. La persona invitada no lee la tabla: solo ve lo suyo con `public.my_staff_invitations()`, que devuelve el nombre del salón y de la ficha. Las tres funciones son `security definer` con `search_path = ''`, y `anon` no puede llamarlas.
- **Lo mínimo** (art. 5.1.c). La invitación guarda solo el email, la ficha, quién invitó y las fechas. Al aceptarla o anularla se borra. El email no aparece en logs ni en errores.

## Alternativas descartadas
- **Enlace con token de un solo uso** (como la gestión de citas). Más piezas (hash, caducidad, página propia) y obliga a abrir el correo en el mismo dispositivo. El email verificado ya demuestra lo mismo.
- **Que el dueño cree la cuenta del profesional** con una contraseña. El dueño conocería la contraseña de otra persona y no podría saber si la cuenta es suya de verdad.
- **Invitar sin ficha** y que el profesional cree la suya. Rompe el modelo actual: las fichas las crea el dueño, con sus servicios y horarios.

## Consecuencias
- Si el profesional entra con un email distinto del invitado, no verá la invitación. El dueño puede anularla e invitar el email correcto.
- Una cuenta puede trabajar en varios salones, uno por invitación aceptada.
- El correo sale por el mismo envío que el de las reservas (Resend, o Mailpit en local y en la CI). Si no hay envío configurado o falla, el dueño ve un aviso y la invitación sigue apareciendo en el panel de la persona invitada: basta con decirle que entre con ese email.
- La seguridad depende de que Supabase Auth exija confirmar el email ("Confirm email" activado en staging y producción, `enable_confirmations` en local). Antes de activar Google u otro proveedor, hay que comprobar que solo da por verificado un email que el proveedor ha verificado.
- Pendiente aparte: hoy un owner aún puede insertar una membership o escribir `staff.user_id` directamente con la API, sin invitación. Conviene cerrar ese camino para que aceptar una invitación sea la única forma de entrar en un equipo.
