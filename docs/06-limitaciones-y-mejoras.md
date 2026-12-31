# Limitaciones conocidas y mejoras futuras

Decisión de Jordi (2026-11-29): por ahora no se contrata ningún plan de pago. Este archivo recoge lo que eso limita y lo que habrá que hacer antes de lanzar o al crecer. Cada punto cita su fuente oficial. Revísalo antes de cada versión.

## Requieren plan de pago

| Tema | Limitación actual | Mejora futura | Fuente |
| --- | --- | --- | --- |
| Protección de `main` (RNF-31) | En un repositorio privado con GitHub Free no hay rulesets. GitHub Flow se cumple por disciplina: nunca se hace push a `main`. | GitHub Pro (o hacer público el repositorio) y un ruleset con PR obligatorio y CI en verde. | ADR 0003; https://docs.github.com/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets |
| Entornos de GitHub | En los repositorios privados con plan Free no hay Environments, así que los secretos de staging son secretos de repositorio. | Con GitHub Pro o Team: un entorno `staging` y otro `production` con revisores. | https://docs.github.com/actions/managing-workflow-runs-and-deployments/managing-deployments/managing-environments-for-deployment |
| Copias de seguridad de la base de datos | En el plan Free de Supabase no hay copias diarias automáticas ni PITR. | Supabase Pro antes de tener datos reales de salones. Mientras tanto, un `supabase db dump` periódico, como recomienda Supabase. | https://supabase.com/docs/guides/platform/backups |
| Pausa por inactividad | Los proyectos Free de Supabase se pausan tras 1 semana sin actividad. Como máximo hay 2 proyectos gratuitos activos. | Supabase Pro para producción. | https://supabase.com/pricing |
| Plan de Vercel | El plan Hobby es para uso personal y no tiene funciones de equipo. Las condiciones de uso comercial están en los términos de Vercel. | Revisar https://vercel.com/legal/terms antes de cobrar a salones y pasar a Pro si hace falta. | https://vercel.com/docs/plans/hobby |
| Base de datos por PR | Staging es una sola base de datos para todos los PR. Con PR apilados, uno posterior aplica sus migraciones antes y el workflow de staging no vuelve a aplicarlas desde las ramas anteriores. | Supabase Branching: una base de datos por PR que se borra al fusionar. Solo existe en los planes de pago. | https://supabase.com/docs/guides/deployment/branching |
| Avisos automáticos por WhatsApp o SMS (RF-27 y recordatorios) | El aviso de retraso se envía a mano desde el móvil del salón: Cortame abre WhatsApp (enlace wa.me) o los mensajes (`sms:`, RFC 5724) con el texto ya escrito en el idioma del cliente. Es gratis, pero cada aviso es un toque. | Envío automático con la API de WhatsApp Business (Meta cobra cada plantilla de utilidad y, desde el 2026-10-01, también los mensajes de servicio, con 1.000 gratis al mes) o con un proveedor de SMS (se paga cada mensaje). Sirve también para recordatorios y confirmaciones. | https://developers.facebook.com/docs/whatsapp/pricing; https://faq.whatsapp.com/5913398998672934; https://www.rfc-editor.org/rfc/rfc5724 |
| MFA de propietarios | El plan Free de Supabase incluye TOTP. La verificación de intentos de MFA con hooks solo existe en Teams y Enterprise. | No hace falta para la iteración 1: TOTP basta. | https://supabase.com/docs/guides/auth/auth-hooks |

## Del plan gratuito que ya usamos

| Tema | Limitación | Qué hacer |
| --- | --- | --- |
| Correo con Resend Free | 3.000 correos al mes, 100 al día y 3 dominios. Sin dominio verificado no se puede enviar a cualquier dirección. | Comprar un dominio (por ejemplo cortame.es) y verificarlo en Resend en la región eu-west-1. |
| Datos en Resend | Resend envía desde la UE, pero los datos de la cuenta se guardan en EE. UU. (DPA con cláusulas tipo y DPF). | Reflejarlo en el registro de tratamientos. Valorar un proveedor con datos en la UE si se exige. ADR 0004. |
| Correo por defecto de Supabase | Si falta `RESEND_API_KEY`, el correo llega en inglés, solo a miembros del proyecto y con un máximo de 2 por hora. | Mantener `RESEND_API_KEY` en los secretos del repositorio. |
| Minutos de GitHub Actions | El repositorio es privado y el plan Free incluye 12 USD al mes de Actions, unos 2.000 minutos en Linux. Se reinician el día 1 de cada mes (UTC). Sin forma de pago, al gastarlos se bloquea Actions hasta el mes siguiente. A finales de noviembre se gastaban unos 500 minutos al día. | ADR 0040: CI por partes, sin repetir en `main` tras cada fusión y dependabot mensual. Si no basta: hacer público el repositorio (minutos gratis en ejecutores estándar) o un ejecutor propio (self-hosted, gratis). Limitaciones de los recortes y lista de lo que hay que hacer si se hace público: ADR 0040. |
| Producción sin Supabase | `cortame.vercel.app` no tiene variables de Supabase y el acceso no funciona allí. Las pruebas se hacen en las previews. | Crear el proyecto de producción (segundo proyecto gratuito o Pro) y su workflow solo desde `main` (RNF-84). |

## Modo prueba con amigos (ADR 0010)

Mientras Cortame solo lo prueban amigos, staging está en modo prueba. Esto significa que:
- todas las páginas muestran el aviso "Versión de prueba";
- los asuntos de los correos empiezan por "[Prueba]";
- las páginas llevan `noindex`;
- la MFA de los propietarios se puede aplazar aunque el salón tenga citas.

**Dónde lo prueban.** En `https://cortame-test.vercel.app`, que sirve la rama `prueba`. En cada fusión, el workflow `rama-prueba.yml` añade a esa rama un commit con exactamente los mismos archivos que `main`. Tiene que ser un commit propio: si `prueba` apuntara al mismo commit que `main`, Vercel no crearía un despliegue para la rama, porque ese commit ya está desplegado como producción. Es la única URL que se abre al público. En Vercel (plan Hobby, gratis) tiene esta configuración:
- **Settings → Domains:** `cortame-test.vercel.app`, asignado al entorno Preview y a la rama `prueba`. Los nombres `.vercel.app` se dan al primero que los pide ([Working with domains](https://vercel.com/docs/domains/working-with-domains)). Si Vercel no deja usarlo, la alternativa gratuita es la URL de la rama, `https://cortame-git-prueba-alonsojordis-projects.vercel.app`.
- **Deployment Protection → Deployment Protection Exceptions:** solo ese dominio. Las demás previews siguen pidiendo iniciar sesión en Vercel.
- **Variables de Preview:**
  - `CORTAME_TEST_MODE=true`, tipo Config, para todo Preview;
  - solo para la rama `prueba`, `SITE_URL=https://cortame-test.vercel.app`, tipo Config, para que el enlace mágico lleve a ese dominio. Supabase de staging ya lo admite como redirección (`supabase-staging.yml`).

**Limitaciones:**
- **Correo.** Sin un dominio propio verificado en Resend, el enlace mágico solo llega al correo de Jordi. El correo de Supabase solo llega a los miembros del proyecto. Mientras no haya dominio, los amigos pueden reservar como clientes, pero no pueden entrar como propietarios. Un dominio cuesta dinero, así que queda pendiente.
- **La URL `vercel.app` pública** no lleva la cabecera `X-Robots-Tag: noindex` de Vercel. La sustituye nuestra etiqueta `noindex`.
- **Peluquerías de Manacor en la demo.** Son negocios reales con equipo, servicios, precios y horario inventados, y citas inventadas hasta el 31-12-2026 (`20261220000000_demo_historial.sql`, que también añade tres meses de historial a los 12 primeros salones del listado). Salen de OpenStreetMap (© colaboradores de OpenStreetMap, licencia ODbL, https://www.openstreetmap.org/copyright): solo el nombre comercial y la zona, sin personas ni teléfonos. Si un negocio pide que se retire, se quita con una migración nueva (la de `20261218000000_demo_manacor.sql` ya aplicada no se edita). Antes de producción, la demo desaparece junto con el modo prueba (ver abajo).
- **Cuenta de prueba (ADR 0017).** Sin correo, los amigos pueden probar con el usuario `test` y la contraseña `test`, que entra como gestor de las dos peluquerías demo, y reservar como clientes sin cuenta. La cuenta y los datos demo se restablecen cada noche (`demo-diaria.yml`) y tras cada despliegue. Lo que escriban en la demo lo ven los demás: la página de reserva demo lo avisa.
- **Base de datos compartida.** Staging es una sola base para todas las previews y para la rama `prueba`. Lo que escriben los amigos lo ven también las previews.
- **No se usan:**
  - los *Sharable Links*, porque en Hobby hay uno solo por cuenta y va por despliegue;
  - los *Custom Environments* y la protección con contraseña, porque son de pago.

### Qué hacer al salir del modo prueba
1. En Vercel, borra `CORTAME_TEST_MODE` de Preview. Producción no debe tenerla nunca, y además el servidor la ignora con `VERCEL_ENV=production`.
2. En Vercel, quita `cortame-test.vercel.app` de *Deployment Protection Exceptions* y de *Domains*. Después, borra el workflow `rama-prueba.yml` y la rama `prueba`, y quita ese dominio de `PREVIEW_REDIRECTS` en `supabase-staging.yml`.
3. En la base de datos del entorno, deja `app.environment.test_mode` en `false`:
   - quita el paso "Modo prueba de staging" de `supabase-staging.yml` y el secreto `CORTAME_TEST_MODE` de la función `send-email`;
   - ejecuta una vez `update app.environment set test_mode = false where id` con `supabase db query --remote`.

   El proyecto de producción nace ya apagado.
4. Comprueba en `/admin` que la web y la base de datos dicen "Apagado".
5. Avisa a los propietarios con citas que aún no tengan la MFA de que tendrán que activarla al entrar.
6. Borra la demo y la cuenta de prueba (ADR 0012, ADR 0017). Sin modo prueba ya no se ofrece ni se restablece, pero sus datos siguen ahí:
   - borra el workflow `demo-diaria.yml` y el paso "Datos de demostración" de `supabase-staging.yml`;
   - con `supabase db query --remote`, borra las citas y los salones demo y las dos cuentas de `app.demo_accounts`.
7. Revisa las cuentas y los salones de los amigos y borra los datos de prueba (RGPD art. 5.1.e, limitación del plazo de conservación). Que nadie haya metido datos reales de otras personas no está garantizado: el aviso lo pide, pero no lo impide.

## Otras mejoras pendientes

- **Límite de tasa de la reserva en Postgres** (ADR 0009). Basta para salones pequeños. Con mucho tráfico, pasar a un almacén en memoria (por ejemplo Upstash Redis, con plan gratuito limitado) sin cambiar la Server Action.
- **Textos legales en borrador** (RF-61, ADR 0018): privacidad, aviso legal, cookies, accesibilidad, contrato de encargo y la información de privacidad de cada salón. Faltan los datos del titular (`[COMPLETAR]`) y la revisión jurídica de `docs/legal/revision-juridica.md`. Solo están en castellano y catalán.
- **Vercel Hobby no tiene contrato de encargo.** El DPA de Vercel solo cubre Pro y Enterprise (https://vercel.com/legal/dpa, §1). Antes de tratar datos reales de clientes hay que pasar a Pro (de pago) o a otro alojamiento con DPA en el plan gratuito.
- **Borrado de clientes inactivos solo en staging** (RNF-55, ADR 0018): `app.purge_inactive_clients()` se ejecuta cada noche desde `demo-diaria.yml`. Producción necesitará su propio workflow programado (o `pg_cron`, si está en el plan). El plazo es fijo (24 meses); RNF-55 pide que lo elija cada salón.
- **Sin copias de seguridad automáticas** en Supabase Free (https://supabase.com/kb/faqs/platform/free-plan-backups). Se pueden hacer a mano con la CLI. Las automáticas son del plan Pro.
- **La sesión del panel se cierra al cerrar el navegador si no se marca «Recordarme en este dispositivo»** (ADR 0018): sin la casilla, las cookies de Supabase son solo de sesión para no necesitar banner.
- **Correos de las citas sin cola de reintentos** (RF-34): se envían justo después de responder (`after()` de Next.js). Si Resend falla, se registra solo el motivo y no se reintenta. La confirmación sigue en la página del enlace de gestión (`/cita/<token>`). La mejora es el patrón outbox de `03-arquitectura.md` §4, con un proceso programado. El cron de Vercel Hobby solo se ejecuta una vez al día, así que haría falta `pg_cron` en Supabase o un plan de pago.
- **Sin `RESEND_API_KEY` no salen correos de citas.** La reserva funciona igual. Para enviar a cualquier dirección, Resend exige verificar un dominio propio (ADR 0004).
- **El `.ics` termina con la limpieza incluida** (la hora en que el profesional queda libre), no con el fin del servicio.
- **Antelación para cambiar o cancelar** (RF-35, RF-36): es la misma que para reservar y la elige cada salón (por defecto, 1 hora; ADR 0024).
- **Cambiar la cita desde el enlace** mantiene el servicio y el profesional. Para cambiar de servicio o de profesional, se cancela y se reserva otra.
- **Citas apuntadas desde la agenda** (RF-21): no envían confirmación al cliente ni le dan enlace de gestión, porque el salón ya habla con él. Si el salón mueve una cita, tampoco se avisa por correo (el enlace en claro solo lo tiene el cliente). Sí se avisa cuando el salón cancela y el cliente dio su email. La mejora es generar un enlace nuevo al apuntar o mover y enviarlo, junto con los recordatorios de RF-40.
- **Una cita apuntada a mano lleva un solo servicio.** Las citas con varios servicios llegarán con la reserva de varios servicios.

- **Recuperar la cuenta si se pierde el móvil de la MFA.** Por ahora solo se puede hacer a mano: Jordi borra el factor desde el panel de Supabase (Authentication → Users). Supabase tiene códigos de recuperación en fase experimental (`mfa.recoveryCodes`). Se añadirán cuando sean estables, igual que las passkeys (ADR 0002).
- Una fuente árabe autoalojada.
- Que las traducciones automáticas (en, de, ar) las revise una persona nativa.
- **Contraseñas filtradas** (ADR 0015). Supabase puede rechazar las contraseñas que aparecen en filtraciones conocidas (HaveIBeenPwned), pero solo en el plan Pro. Mientras tanto, se exigen al menos 8 caracteres con letras y números, y los dueños tienen la MFA (RNF-01).
- **Entrar con Google** (ADR 0015). Está pendiente de que Jordi cree una credencial OAuth gratuita en Google Cloud y la ponga en Supabase.

## QR, cartel e identidad del salón (ADR 0020)

- **Fotos de hasta 4 MB.** El límite sale del tamaño máximo de petición de las funciones de Vercel (4,5 MB en el plan gratuito). Mejora: reducir la foto en el navegador antes de subirla (canvas), o subirla directa a Storage con una URL firmada y procesarla después.
- **Las visitas por origen son aproximadas.** Sin cookies no se distingue a quien vuelve; cuentan las cargas de la portada, no las reservas. Los robots se filtran solo por su nombre. Mejora: guardar el origen en la reserva (`appointments`) para medir reservas por canal.
- **Los pasos de Instagram no están comprobados con su ayuda oficial** (sí los de Google, el 1 de diciembre de 2026). Hay que revisarlos de vez en cuando: ambos cambian sus menús.
- **Cartel solo en es, ca, en y de, y solo con letras latinas.** Las tipografías autoalojadas son el subconjunto latino; un nombre con otros alfabetos se imprime con «?». Mejora: fuente árabe y latina extendida (ya anotada arriba).
- **Dos copias de las tipografías** (`public/fonts` en `.woff2` para la web y `apps/web/server/share/fonts` en `.ttf` para el PDF), porque `fontkit` no recorta `.woff2`.
- **La política de cancelación es solo texto.** La antelación real sigue siendo fija (1 hora, RF-35) hasta que sea configurable con RF-36.
- **Google Business Profile admite un enlace por dominio.** Si el salón usa Cortame también como «Sitio web», Google puede rechazar el enlace de «Reserva».

## Fichas de cliente (ADR 0021)

- **Sin registro de auditoría de fichas.** El requisito pide anotar quién ve o cambia una ficha (RF-64, RNF-40), pero el registro de auditoría todavía no existe. Mejora: cuando exista, registrar ver, editar, unir, exportar y suprimir, sin datos personales dentro.
- **Un profesional ve todas las fichas de su peluquería** (decisión de Jordi, 2026-12-01; ADR 0021). Nunca las de otras peluquerías: lo impide la RLS y lo prueba `supabase/tests/client_files.test.sql`. Si algún día un profesional debe ver solo a sus clientes, hay que cambiar la política de `clients` y la agenda.
- **Búsqueda en el navegador, hasta 2000 fichas.** Suficiente para 1 a 5 personas. Mejora: buscar en Postgres con `app.search_fold` y paginar.
- **Unir fichas no se puede deshacer.** Mejora: guardar la unión durante unos días para poder revertirla.
- **Exportar un cliente es JSON, no ZIP con CSV.** El formato para llevarse todo el salón llega con RF-62 (prompt 9).
- **Las notas técnicas son texto libre.** La ficha técnica de color estructurada (RF-2A) es de fase 2.
- **Tras suprimir, el móvil ficticio empieza por `+999`.** Si algún día se asignara ese prefijo, habría que cambiarlo.

## App instalable y avisos push (ADR 0022)

**Requiere a Jordi (pendiente):**
- **Claves VAPID.** Hasta que existan, los avisos están apagados y la pantalla «Avisos» lo dice. Generarlas una sola vez con `pnpm --filter @cortame/web push:keys` y guardarlas en Vercel (Project Settings, Environment Variables): `VAPID_PRIVATE_KEY` como **Secret** (solo servidor, entornos Production y Preview), y `VAPID_PUBLIC_KEY` y `VAPID_SUBJECT` como **Config** (mismos entornos). `VAPID_SUBJECT` es un contacto real, por ejemplo `mailto:tu-correo@…`; Apple rechaza `localhost`. No cambiarlas después: invalida todas las suscripciones. Guía paso a paso: `docs/guias/avisos-push-claves-vapid.md`.
- **Cambiar `VAPID_SUBJECT` antes de producción.** En las pruebas se usa un correo personal; hay que ponerlo a un contacto del proyecto (`mailto:avisos@<dominio>` o `https://<dominio>/contacto`) cuando haya dominio (prompt 2). Cambiarlo no invalida las suscripciones (RFC 8292, apartado 3): basta editar la variable en Vercel y volver a desplegar.
- **Probar en un móvil real.** Ninguna prueba automática puede recibir un aviso de Google, Apple o Mozilla. Con las claves puestas: en Android, abrir la preview en Chrome y activar los avisos; en iPhone (iOS 16.4 o superior), añadir Cortame a la pantalla de inicio, abrirlo desde el icono y activarlos. Debe llegar el aviso de prueba y, al reservar como cliente, el de cita nueva.
- **Recordatorios al cliente y confirmación activa (RF-43)** dependen del prompt 4 (envío de mensajes), que necesita el dominio (prompt 2).

**Limitaciones conocidas:**
- Sin modo sin conexión: no se guarda ninguna página en el dispositivo (RNF-54). Mejora posible: una página de «sin conexión».
- La app instalada abre siempre en castellano (`start_url` es `/panel`): la web no recuerda el idioma sin cookie (ADR 0011, 0018). Cada persona lo cambia con el selector.
- En iPhone y iPad los avisos solo funcionan con la web añadida a la pantalla de inicio (iOS 16.4 o superior). Fuente: https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/
- Solo se avisa de reservas y cancelaciones hechas por el cliente. Mejora: avisar de cambios de hora y de «cliente sin confirmar» (RF-43).
- Los avisos de un servicio caído no se reintentan: el aviso es una ayuda, la agenda es la fuente de verdad. Mejora: cola con reintentos.
- Sin pantalla para ver ni borrar los dispositivos de otras personas del equipo: cada persona gestiona los suyos.
- Lighthouse ya no tiene categoría PWA; la instalabilidad se comprueba en DevTools, pestaña Application (https://developer.chrome.com/blog/update-install-criteria).

## Exportación y registro de actividad (ADR 0023)

- **La exportación es un ZIP de CSV y .ics, sin Excel (.xlsx).** Los CSV se abren en Excel con las tildes bien. Mejora: .xlsx si los salones lo piden.
- **Sin ZIP64.** Un ZIP no pasa de 4 GB ni de 65.535 archivos; para 1 a 5 personas sobra. Si se superara, falla con error en vez de dar un archivo corrupto.
- **Se lee todo en una petición del servidor** (hasta 50.000 filas por tabla y una exportación por minuto y salón; el plan Hobby de Vercel limita memoria y tiempo de las funciones: https://vercel.com/docs/functions/limitations). Mejora para salones muy grandes: generar el archivo en segundo plano y avisar por correo.
- **Recepción puede llenar el registro** llamando a la función de apuntar la exportación de un cliente, y esas entradas desplazan a las reales en la vista de 200. Mejora: que lleve la ficha exportada y limitar la frecuencia, y paginar.
- **El registro muestra las últimas 200 entradas** y no se puede filtrar ni descargar. Mejora: paginar y exportar el registro.
- **El registro no recoge todavía** los accesos (ADR 0059 ya apunta servicios y horario del salón; la baja ejecutada no se apunta porque el registro desaparece con el salón). Las acciones de los clientes por su enlace tampoco: no son del equipo.
- **El registro guarda el id de la cuenta**, no su nombre. Si una cuenta se elimina, aparece como «Cuenta que ya no está en el equipo».
- **La instalación (P8) quedó sin:** página sin conexión y caché de lo estático, atajos «Hoy» y «Nueva cita» en el icono, aviso «cliente sin confirmar» (depende de RF-43, prompt 4), borrado de las suscripciones al revocar el acceso (hoy un dispositivo solo recibe avisos de salones de los que su cuenta sigue siendo miembro: se filtra al enviar), auditoría Lighthouse en la CI (Lighthouse ya no tiene categoría PWA) y el apartado del ADR 0022 sobre lo que la PWA no cubre frente a la app nativa (hápticos, widgets, offline completo).

## Importación (ADR 0023, RF-63)

- **Solo CSV, sin Excel (.xlsx).** Se pide guardar como «CSV UTF-8». Mejora: leer .xlsx si los salones lo piden (supondría una librería nueva y vigilar su seguridad).
- **2.000 filas y 1 MB por archivo** (la API de Supabase corta las consultas a los 8 s: https://supabase.com/docs/guides/database/postgres/timeouts). Para más, partir el archivo. Mejora: importar por lotes encadenados.
- **No se valida el horario del salón ni del profesional**: una cita de otra agenda puede caer fuera de horario; solo se respeta el anti-solape. Mejora: avisar de las que quedan fuera.
- **Un `citas.csv` exportado por Cortame no distingue las canceladas** al importarlo (no se lee la columna `estado`). Mejora: saltar las canceladas o importarlas como tales.
- **Cada cita se importa con un solo servicio.** Los servicios combinados llegarán con el prompt 10.
- **No se trae el historial ni las notas** de la agenda anterior: solo clientes y citas futuras (RF-63). Mejora: importar citas pasadas como historial.
- **El idioma de los clientes importados es el del salón**; no se lee de una columna.
- **La plantilla es solo la fila de cabeceras**, para que nadie importe sin querer una fila de ejemplo.

## Baja del salón (ADR 0023, RF-65)

- **Pendiente de Jordi: `CRON_SECRET` en Vercel.** Crear una variable `CRON_SECRET` de tipo **Secret**, solo en el entorno **Production**, con una cadena aleatoria de al menos 16 caracteres (por ejemplo, `openssl rand -hex 32`). Vercel la envía sola como `Authorization: Bearer` a la tarea programada. Sin ella la ruta responde 404 y las bajas no se ejecutan solas (se pueden ejecutar a mano con «Borrar el salón ahora»). Como la preproducción no es Production, allí la tarea no corre.
- **Límites de las tareas de Vercel en el plan Hobby (gratuito):** una vez al día como máximo, con un margen de hora, y solo en el despliegue de Production (https://vercel.com/docs/cron-jobs/usage-and-pricing). Por eso la espera mínima real es de «hasta un día más». Mejora: plan de pago o un programador externo para ejecutar cada hora.
- **El justificante no se envía por correo**: se muestra el enlace en la pantalla. Mejora cuando exista el correo propio (prompt 4).
- **La cuenta personal del propietario no se borra** con el salón. Mejora: baja de la cuenta (RF aparte).
- **Las copias de seguridad de Supabase no se pueden borrar a la vez**: el plan gratuito no hace copias automáticas (https://supabase.com/kb/faqs/platform/free-plan-backups). Con un plan de pago habría que fijar cuánto tardan en caducar y decirlo en el aviso de privacidad.
- **Los clientes no reciben aviso** de que el salón se da de baja; el salón es el responsable de su agenda.
- **La exigencia de exportar es una salvaguarda, no un control de seguridad**: el propietario podría anotar la acción `export` llamando él mismo a `record_audit`. Solo se perjudicaría a sí mismo (es su salón). Mejora: anotar la descarga solo desde el servidor, y una vez entregado el ZIP entero.
- **`deleteNow` ya comprueba de forma explícita** (ADR 0059): `owner_deletion_due` exige propietario con segundo factor antes de usar la clave secreta.

## Fases reales y antelación (ADR 0024)

- **Las citas anteriores a la migración siguen bloqueando todo su tiempo** (un solo tramo activo). Solo las nuevas liberan al profesional durante la exposición. No hace falta actuar: se van sustituyendo solas.
- **La tira de días muestra 14 días**, con «Ver más días» hasta la antelación máxima (ver «Ver más días en la reserva»). La agenda del salón conserva los 14 días.
- **El máximo de días no se repite en Postgres**, solo en el motor, que recalcula el hueco justo antes de reservar. La mínima sí se repite.
- **La exposición se considera tiempo dentro del salón**: la cita entera tiene que caber en el horario, aunque no ocupe al profesional.
- **La agenda no dibuja las exposiciones de forma distinta**: se ve la cita entera. Mejora: marcar en la agenda el tramo en que el profesional está libre.

## Listado de peluquerías y demo de diciembre (ADR 0026)

- **El listado no pagina: muestra como mucho 100 salones.** Mejora: paginar o buscar dentro del listado cuando haya más.
- **La población se saca de la dirección** (lo que hay tras la última coma, sin código postal). Si un salón escribe la dirección sin coma, sale en «Todas» pero no en ninguna población; «València» y «Valencia» cuentan como poblaciones distintas. Mejora: campo «población» propio en el alta y en el perfil del salón, con lista de municipios (INE).
- **En producción el listado empieza vacío**: solo salen los salones que activan «Aparecer en el buscador» (ADR 0013).
- **La demo ya no caduca (2026-12-30).** Cada restablecimiento nocturno llena los 30 días siguientes de todos los salones demo (`app.demo_history_seed`). Las citas fijas de diciembre de 2026 que añade `demo_seed_december` pasan a ser historial.

## Servicios combinados (ADR 0024)

- **No se cambia la hora de una cita con varios servicios** ni desde el enlace del cliente ni desde la agenda: se cancela y se reserva de nuevo (o se llama al salón). Mejora futura: mover todos los servicios juntos con el mismo motor (`findComboSlots`).
- **El salón no apunta citas combinadas desde la agenda**: solo por la reserva pública. Mejora futura: la misma elección de varios servicios en «Apuntar cita».
- **La cita combinada se dibuja en la columna del primer profesional** de la agenda del día; los demás ven los tramos como ocupados, pero no el bloque.
- El motor prueba todos los órdenes (hasta 24) y hasta 24 combinaciones de profesionales por hora ofrecida: suficiente para salones de 1 a 5 personas.

## Repetir mi última cita (RF-39)

- El botón «Repetir esta cita» sale en la página del enlace de una cita **pasada o cancelada** (la activa se cambia o se cancela). Lleva el mismo servicio (o servicios) y profesional como parámetros de la página de reserva, sin datos personales.
- No se prerrellenan nombre, móvil ni email: el cliente los escribe de nuevo (sin cuenta y sin guardar nada que no haya escrito él). Mejora futura: recordar los datos en su navegador con su permiso.

## Reservar con móvil o con email (ADR 0025)

- **Quien reserva solo con el móvil no recibe confirmación ni recordatorio**: no hay envío de SMS ni de WhatsApp (de pago y pendientes del dominio y del prompt 4). Para gestionar su cita depende de guardar el enlace de la pantalla de confirmación. Mejora: SMS o WhatsApp automáticos y botón «Añadir al calendario».
- **La importación CSV exige móvil** en cada cliente. Mejora: admitir filas solo con email.
- **Las fichas sin móvil no se pueden reimportar** desde la exportación del salón hasta que la importación admita filas solo con email.
- **Una ficha con móvil y otra solo con email de la misma persona no se unen solas**: el salón las une a mano («Unir con otra ficha»).
- **El email de la reserva no se verifica**: quien escribe el email de otra persona sin móvil mete su cita en la ficha de esa persona (igual que ya pasaba con el móvil). Mejora: verificar el email o el móvil.

## Citas recurrentes (RF-29, ADR 0027)

- **Solo se crean desde «Apuntar cita» de la agenda**, no desde la reserva pública. Mejora: que el cliente reserve una serie con su enlace.
- **Las fechas que no se pueden reservar no se guardan**: se ven en la página de resultado y se pierden al salir de ella. Mejora: lista de «pendientes de recolocar» en la ficha del cliente.
- **Mover una cita de la serie no recalcula las siguientes.** Mejora: «mover esta y las siguientes».
- **No se pueden añadir más citas a una serie ya creada** (se crea otra). Mejora: ampliar la serie.

## Lista de espera (RF-38): pendiente

- Depende del prompt 4 (infraestructura de correo con dominio propio), que no se hace hasta que Jordi compre el dominio: el aviso «se ha liberado un hueco» necesita enviar correos a quien está en la lista. Sin ese envío, la lista no sirve. Queda anotada para cuando exista el dominio y el SMTP propio.

## Buscador con vista rápida de huecos (RF-3D)

- **La vista rápida enseña las horas del primer servicio del salón**, con cualquiera del equipo, en los próximos 7 días. Mejora: elegir el servicio y el día desde el propio resultado.
- **Solo los 10 primeros salones de cada página llevan horas**: cada uno cuesta varias consultas. Mejora: calcular las horas en la base de datos o guardarlas unos minutos en caché cuando haya muchos salones.
- **El buscador se actualiza al escribir** con una pausa de 350 ms y sin guardar nada del texto (RNF-41); cada pausa es una petición al servidor. Mejora: límite de peticiones por IP si hace falta.
- **Sugerencias al escribir, sin mapa**: el buscador sugiere poblaciones y peluquerías con los datos propios (`/api/sugerencias`, sin servicios de terceros). Un mapa interactivo necesita coordenadas de cada salón y mosaicos de mapa: los de OpenStreetMap no se pueden usar en producción sin cumplir su política de uso (https://operations.osmfoundation.org/policies/tiles/) y cargarlos desde el navegador envía la IP del cliente a un tercero (RGPD y regla «ningún recurso de terceros»). Mejora: guardar latitud y longitud al dar de alta el salón y servir los mosaicos desde un servidor propio o un proveedor europeo con contrato de encargado del tratamiento (puede tener coste).
- **Las sugerencias leen hasta 100 peluquerías**: salen del mismo listado público (máximo 100, ADR 0026). Mejora: una función SQL con búsqueda por prefijo cuando haya más.
- **«Tus datos» anuncia recordatorios por WhatsApp que todavía no se envían**: por decisión de Jordi (2026-12-03) el texto ya dice que quien da el móvil recibirá recordatorios de su cita por WhatsApp. Hoy solo existe el aviso de retraso (RF-27), que el salón envía a mano con un enlace de WhatsApp. **Antes de abrir la producción al público** hay que elegir: (a) tener ya el envío automático (API de WhatsApp Business de Meta, de pago por mensaje, RF-45), o (b) elegir «No anunciarlos» en /admin → Ajustes (ADR 0030; `WHATSAPP_REMINDERS=off` en Vercel sigue valiendo de reserva) para que el texto vuelva a decir solo «el salón puede avisarte por WhatsApp si cambia algo». Anunciar a los consumidores un servicio que no existe puede considerarse práctica engañosa (Directiva 2005/29/CE, artículo 6, y Ley 3/1991 de Competencia Desleal, artículo 5).

## Informes sencillos (RF-72, ADR 0028)

- **Sin ingresos ni propinas**: no hay cobros registrados. Llegarán con el depósito y la suscripción (prompt 13, de pago y pendiente de decisiones de Jordi).
- **Las cancelaciones tardías no distinguen quién canceló**: si cancela el salón con menos de 24 horas, también cuenta. Mejora: guardar quién canceló (`cancelled_by`) y contar solo las del cliente.
- **El umbral de 24 horas es fijo** (no es el aviso mínimo configurable del salón). Mejora: usar el aviso mínimo del salón.
- **La ocupación no descuenta las exposiciones como horas libres del profesional** (se cuenta solo el tiempo activo) y no distingue las citas de varios profesionales de un mismo servicio: cada tramo cuenta en el suyo.
- **Los clientes que no vuelven**: máximo 20 y sin teléfono en la lista (el enlace lleva a la ficha, donde está el botón de llamar). Mejora: exportar la lista y enviar un aviso (necesita el correo del prompt 4).
- **Sin comparación con el periodo anterior ni exportación** de los informes. Mejora futura.

## Depósito y suscripción (RF-70, RF-71): propuesta pendiente de Jordi

- El MVP **no cobra nada**. La propuesta (ADR 0029) recomienda no pedir depósito de momento (política de cancelación visible y confirmación de un toque), cobrar la cuota por transferencia o SEPA con facturas de su gestor y no emitir facturas desde Cortame (evita Verifactu como productor del software).
- Lo que requiere decisión o acción de Jordi: alta como autónomo o sociedad, IVA y facturación con un gestor, cuenta de Stripe si algún día hay depósito, y una revisión jurídica de los puntos marcados «por verificar» en el ADR.

## «Mis citas» solo en el dispositivo (ADR 0031)
- Hoy «Mis citas» se apoya en una cookie del navegador: no sigue a la persona entre dispositivos. Mejora futura: «Continuar con Google» opcional (falta la credencial de Google Cloud de Jordi) para ligar las citas a una cuenta.

## Token de Supabase para el despliegue a staging

El secreto `SUPABASE_ACCESS_TOKEN` de GitHub debe ser un token con permisos limitados al proyecto `cortame-staging`. Para que el trabajo `supabase-staging` pase entero hacen falta, además de la contraseña de la base de datos, estos permisos ([documentación oficial](https://supabase.com/docs/guides/platform/personal-access-tokens)):

- Lectura y escritura: Edge Functions, Edge Function secrets y Auth config.
- Solo lectura: Add-ons, Connection pooling, Database, Database config, SSL enforcement, Network restrictions, Data API config, Realtime config y Storage config.

Si falta alguno, el trabajo imprime al final qué endpoint devuelve 403 y qué permiso pide.

## Ver más días en la reserva (RF-36)

- La tira enseña 14 días y «Ver más días» / «Días anteriores» pasan de dos semanas en dos semanas, hasta la antelación máxima del salón. El bloque sale del día elegido en la dirección (sin parámetros nuevos). Solo en la reserva pública y en el cambio desde el enlace; la agenda del salón conserva los 14 días.
- En las dos semanas siguientes no sale «Lo antes posible» (es del primer hueco).

## Confirmación activa (ADR 0055, RF-43)

- La confirmación solo se ve en «Recordar las citas de mañana» y en la página del enlace. Mejora: marcar en la agenda las citas recordadas y sin confirmar, y avisar por push al salón. Depende de los recordatorios automáticos (RF-40, dominio de correo).
- Quien reservó antes del cambio y conserva el enlace de su correo también puede confirmar: el botón sale a quien vuelve al enlace.
