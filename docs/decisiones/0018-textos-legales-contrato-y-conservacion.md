# ADR 0018 · Textos legales, contrato de encargo, cookies de sesión y conservación

Fecha: 2026-12-01 · Estado: aceptada (textos en borrador hasta la revisión jurídica) · Relacionada: ADR 0002, 0004, 0009, 0011 · Requisitos: RF-61, RNF-50 a RNF-56, RNF-63 · RGPD art. 5, 12 a 14, 28, 30 y 32 · LOPDGDD art. 11 · LSSI-CE art. 10 y 22.2

## Contexto
Antes de que un salón real meta datos de sus clientes hacen falta los textos legales, el contrato de encargo del tratamiento y una regla de conservación. Cortame tiene dos papeles: es **responsable** de los datos de las cuentas de los salones y **encargado** de los datos de los clientes de cada salón, que es el responsable (RGPD art. 4.7, 4.8 y 28).

## Decisión
- **Cinco páginas públicas** con pie en todas las páginas: `/privacidad`, `/aviso-legal`, `/cookies`, `/accesibilidad` y `/contrato-encargo` (que incluye la lista de subencargados, RNF-56).
  - Los textos viven en `packages/i18n/src/legal/` (`es.ts`, `ca.ts`), como datos con secciones y listas. Un test comprueba que castellano y catalán tienen la misma estructura y los mismos `[COMPLETAR]`.
  - **No se traducen de forma automática.** En inglés, alemán y árabe se muestra el castellano con un aviso y `lang="es"` (WCAG 3.1.2). Una traducción automática de un texto legal podría decir otra cosa.
  - Los datos del titular quedan como `[COMPLETAR: ...]`. No se inventan.
- **Información por capas** (LOPDGDD art. 11): la primera capa va junto a la casilla de la reserva y en `/entrar` y `/entrar/crear-cuenta`. La segunda capa de la reserva es la página de privacidad de cada salón (`/s/<slug>/privacidad`), que enlaza la política de Cortame y el contrato.
- **Contrato de encargo aceptado al crear el salón** (art. 28.9 admite el formato electrónico).
  - `public.processing_agreements` guarda versión, quién y cuándo. Nadie la escribe directamente; solo `create_salon` y `accept_processing_agreement`, que fijan esos datos. Nadie puede cambiarla ni borrarla. Solo el propietario la ve (RLS y pgTAP de acceso cruzado).
  - `create_salon` exige `p_agreement_version` igual a `app.processing_agreement_version()`; la versión de 6 argumentos se borra para que no quede un alta sin contrato.
  - La versión es una fecha (`2026-12-01`) y está a la vez en `packages/core` (`PROCESSING_AGREEMENT_VERSION`) y en la base de datos; un test comprueba que coinciden. Una versión nueva del contrato es una migración nueva; los salones la aceptan desde `/panel/salones/<id>/contrato`, y el inicio del salón avisa mientras falte.
- **Solo cookies exentas, sin banner** (LSSI-CE art. 22.2, RNF-54).
  - La guía de la AEPD sobre cookies (2024, §1) solo exime las de autenticación "únicamente de sesión". `@supabase/ssr` las crea con 400 días de vida, así que `asSessionCookie()` les quita la caducidad en `proxy.ts` y en `server/supabase/server.ts`: se borran al cerrar el navegador. Las órdenes de borrado (`maxAge: 0`) se respetan.
  - **«Recordarme en este dispositivo»** (decisión de Jordi, 2026-12-01): una casilla, sin marcar, en el enlace mágico y en la contraseña. Marcarla es el consentimiento para una cookie persistente (RGPD art. 4.11 y considerando 32). Entonces se guarda `cortame_recordar` (`HttpOnly`, 400 días) y las cookies de Supabase conservan sus 400 días; `authCookieOptions()` decide según esa cookie. Con el enlace mágico, la elección no viaja en el enlace: `requestMagicLink` guarda `cortame_recordar=pedido` (15 minutos) en el navegador que lo pide y `/auth/confirm` solo la convierte en sesión persistente si la encuentra. Así nadie puede pedir un enlace para el correo de otra persona y dejarle una sesión de 400 días donde lo abra. La cuenta de prueba (test/test, ADR 0017) entra por el formulario de contraseña y sigue la misma regla. «Cerrar sesión» borra `cortame_recordar`, para retirar el consentimiento igual de fácil (art. 7.3). La política de cookies lo explica.
  - `localeCookie: false` en next-intl: con `localeDetection: false` (ADR 0011) la cookie `NEXT_LOCALE` no servía para nada. Así, quien solo mira o reserva no recibe ninguna cookie. Un e2e lo comprueba.
- **Conservación** (art. 5.1.e, RNF-55): `app.purge_inactive_clients(24)` borra a los clientes sin ninguna cita, pasada o futura, en 24 meses, con su historial. Es una instrucción del salón recogida en el contrato (cláusula 9). Se ejecuta cada día en staging desde el workflow `demo-diaria.yml`, que ya existía y es gratuito; solo el rol `postgres` puede llamarla.
- **Registro de actividades** (art. 30) en `docs/legal/registro-de-tratamientos.md`, como responsable y como encargado, hecho a partir de lo que guarda el código. La lista de lo que debe revisar un jurista está en `docs/legal/revision-juridica.md`.

## Alternativas descartadas
- **Banner de cookies.** Con solo cookies exentas no lo pide la ley, y añadiría un paso a cada cliente (premisa de sencillez).
- **Mantener la cookie de sesión de 400 días para todos.** Pediría consentimiento a cada persona que entra, con banner o casilla obligatoria.
- **Anonimizar en lugar de borrar.** Con nombre, móvil y citas de un salón pequeño, es fácil volver a identificar a la persona; borrar es más seguro y sencillo.
- **pg_cron.** La documentación de Supabase no deja claro si está en el plan gratuito; el workflow diario ya existe y no cuesta nada.

## Consecuencias
- Quien no marque «Recordarme» tendrá que volver a entrar tras cerrar el navegador. En móvil, los navegadores suelen mantener la sesión mientras no se cierre del todo.
- Un banner solo hará falta si algún día se añaden cookies no exentas que no dependan de una acción como esa casilla.
- Las altas desde código o desde tests tienen que pasar `p_agreement_version`.
- Antes de producción: completar los `[COMPLETAR]`, la revisión jurídica, y programar `app.purge_inactive_clients()` también en producción (ver `docs/06-limitaciones-y-mejoras.md`).
- El DPA de Vercel solo cubre los planes Pro y Enterprise (https://vercel.com/legal/dpa, §1). Con el plan Hobby no hay contrato de encargo con Vercel: no se pueden tratar datos reales en Hobby.

## Fuentes
- RGPD: https://eur-lex.europa.eu/eli/reg/2016/679/oj
- LOPDGDD (Ley Orgánica 3/2018): https://www.boe.es/buscar/act.php?id=BOE-A-2018-16673
- LSSI-CE (Ley 34/2002): https://www.boe.es/buscar/act.php?id=BOE-A-2002-13758
- AEPD, Guía sobre el uso de las cookies (2024): https://www.aepd.es/guias/guia-cookies.pdf
- Directiva (UE) 2019/882, considerando 70 (microempresas): https://eur-lex.europa.eu/legal-content/ES/TXT/?uri=CELEX:32019L0882
- Ley 11/2023: https://www.boe.es/buscar/act.php?id=BOE-A-2023-11022
- Supabase, copias en el plan gratuito: https://supabase.com/kb/faqs/platform/free-plan-backups
- next-intl, cookie de idioma: https://next-intl.dev/docs/routing/configuration#locale-cookie
