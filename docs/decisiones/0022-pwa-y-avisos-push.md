# ADR 0022 · App instalable (PWA) y avisos push al salón

Fecha: 2026-12-01 · Estado: aceptada · Relacionada: ADR 0018 (sin datos en el navegador de quien mira o reserva), ADR 0004 (correos) · Requisitos: RF-44 (RF-43 depende de los recordatorios, ver docs/06) · RNF-41, RNF-54 · RGPD art. 5.1.c y 32 · LSSI-CE art. 22.2

## Contexto
Un salón de 1 a 5 personas no tiene la agenda abierta todo el rato. Quiere enterarse en el móvil cuando entra o se cae una cita, sin instalar nada de una tienda de aplicaciones. La web ya envía un correo al cliente; falta el aviso al equipo.

## Decisión
**La web es instalable** (PWA): manifiesto (`app/manifest.ts`), iconos de 192 y 512 px más uno «maskable», `display: standalone` y `start_url: /panel`. Los iconos salen de `app/icon.svg` con `apps/web/scripts/pwa-icons.mjs` (sharp, que ya es dependencia). Sin modo sin conexión: no se guarda ninguna página ni dato en el dispositivo.

**Avisos push con Web Push estándar** (RFC 8030, VAPID RFC 8292, cifrado RFC 8291). Sin Firebase ni servicio de terceros propio: el navegador da la dirección (endpoint) y Cortame envía directamente al servicio de avisos de Google, Apple o Mozilla.
- Se avisa cuando **un cliente reserva** o **cancela por su enlace**, a la propiedad, a recepción y al profesional de esa cita. Cuando el propio salón cancela no se avisa: quien lo hace ya lo sabe.
- El aviso dice el salón, el día, la hora y el servicio. **Nunca el nombre ni el teléfono del cliente**: el aviso se ve con el móvil bloqueado y pasa por un tercero (RNF-41, art. 5.1.c).
- Se envía en el idioma con el que se activó en ese dispositivo, después de responder (`after()` de Next.js), igual que los correos: un servicio de avisos caído nunca retrasa ni rompe una reserva. `TTL` de 6 horas: un aviso viejo no sirve.
- Al activar se envía un aviso de prueba: confirma que funciona y cumple la regla de Apple de mostrar siempre algo tras recibir un push (si no, Safari retira el permiso).
- Si el servicio responde 404 o 410, la suscripción ya no existe y se borra (RFC 8030, 5.4).

**Dónde se activa.** Pantalla «Avisos» del panel (`/panel/avisos`, enlace en la cabecera). El permiso se pide al pulsar el botón, nunca al cargar la página (Safari y Firefox lo exigen). Se activa por dispositivo.

**iPhone y iPad.** Web Push solo funciona desde iOS y iPadOS 16.4 y con la web añadida a la pantalla de inicio y abierta desde ese icono (WebKit, «Web Push for Web Apps on iOS and iPadOS»). Fuera de ese caso la pantalla explica los pasos en vez de ofrecer un botón que no puede funcionar. `beforeinstallprompt` no está soportado en todos los navegadores (MDN lo marca «Limited availability»), así que el botón «Instalar» solo aparece donde el navegador lo ofrece y en iOS se dan las instrucciones a mano.

**Datos.** `public.push_subscriptions`: usuario, endpoint, claves `p256dh` y `auth_secret`, idioma. El endpoint es un secreto (quien lo tiene puede enviar avisos a ese dispositivo): la RLS solo deja ver y borrar las propias, el navegador no puede leer las claves (permiso de columnas), solo se crea con `register_push_subscription` (`security definer`, `search_path = ''`, exige pertenecer a un salón) y el servidor las lee con la clave secreta solo para enviar. Un dispositivo pertenece a una cuenta: si otra persona lo activa en el mismo navegador, pasa a ella. No se guarda agente de usuario ni IP. Como el servidor hace una petición HTTPS al endpoint guardado, solo se aceptan los servicios de avisos de los navegadores (FCM de Google, Mozilla, Apple y Windows), sin puerto ni IP, tanto en Zod (`isPushServiceUrl`) como en un `check` de la tabla: así nadie puede usar los avisos para hacer que el servidor llame a otro sitio (SSRF). Cada envío tiene un plazo de 5 s, hay un máximo de 10 dispositivos por persona (se descartan los más antiguos) y un dispositivo ajeno solo pasa a otra cuenta si trae las mismas claves. Solo se avisa a quien sigue siendo miembro del salón (`memberships`), aunque `staff.user_id` apunte a otra cuenta. Revisión de seguridad hecha antes del PR.

**Claves VAPID.** `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` y `VAPID_SUBJECT` (`mailto:` o `https:`; Apple rechaza `localhost`), solo en el servidor. Se generan una vez (`pnpm --filter @cortame/web push:keys`) y no se cambian: cambiarlas invalida todas las suscripciones. Sin ellas los avisos quedan apagados y la pantalla lo dice; todo lo demás funciona.

**Seguridad de la web.** La CSP añade `worker-src 'self'` y `manifest-src 'self'`: con `strict-dynamic`, `script-src 'self'` no basta para registrar el service worker. `/sw.js` se sirve sin caché. El service worker solo abre direcciones de la propia web.

**Dependencia nueva.** `web-push` 4.0.0 (licencia MPL-2.0, que obliga solo a publicar cambios en sus propios archivos; usada como librería no afecta al código de Cortame). Mantenida por la organización web-push-libs; dependencias directas: `jws`, `asn1.js`, `http_ece` y `https-proxy-agent`. Hace el cifrado y la firma VAPID, que no se deben reimplementar. Con `@types/web-push` en desarrollo, porque la 4.0.0 no trae tipos.

## Alternativas descartadas
- Firebase Cloud Messaging: un proveedor más con datos en EE. UU. y una cuenta de Google para algo que el estándar ya hace.
- Guardar el estado en `localStorage` para saber si está activado: se pregunta al navegador (`getSubscription`) y a Postgres; el aviso legal de cookies sigue siendo cierto (ADR 0018).
- Pedir el permiso nada más entrar al panel: lo bloquean los navegadores y molesta.

## Consecuencias
- Las pruebas e2e no pueden usar los servicios de avisos reales: sustituyen la suscripción por una de pega y comprueban el permiso, el guardado con RLS y el borrado. La entrega real a un móvil se prueba a mano (docs/06).
- Los textos legales (privacidad y cookies) y el registro de tratamientos recogen el tratamiento nuevo.
- RF-43 (confirmación activa de la cita) y los recordatorios al cliente necesitan enviar mensajes al cliente (prompt 4, que depende del dominio): quedan pendientes.
