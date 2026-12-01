# Registro de actividades de tratamiento de Cortame

Versión del 1 de diciembre de 2026 · RGPD art. 30 · RNF-51 · ADR 0018 · **Borrador pendiente de revisión jurídica** (ver `revision-juridica.md`).

Hecho a partir de lo que el código guarda de verdad (`supabase/migrations/`, `apps/web/server/`). Si cambia una tabla o un proveedor, se actualiza este archivo en el mismo PR.

> El artículo 30.5 exime del registro a las organizaciones de menos de 250 personas, salvo que el tratamiento no sea ocasional. El de Cortame es continuo, así que el registro se lleva.

## Datos de Cortame

| Campo | Valor |
|---|---|
| Responsable (tratamientos A a C) y encargado (tratamiento D) | [COMPLETAR: nombre o razón social] |
| NIF | [COMPLETAR: NIF] |
| Domicilio | [COMPLETAR: domicilio] |
| Contacto de privacidad | [COMPLETAR: email de contacto] |
| Delegado de protección de datos | No se ha nombrado: Cortame no está en los casos del art. 37 RGPD ni del art. 34 LOPDGDD [COMPLETAR: confirmar con el jurista] |

## Proveedores (encargados de Cortame y subencargados de los salones)

| Proveedor | Para qué | Ubicación de los datos | Garantía para transferencias | Fuente |
|---|---|---|---|---|
| Supabase, Inc. (EE. UU.) | Base de datos Postgres y autenticación | Fráncfort, Alemania (proyecto `cortame-staging`; producción también en la UE) | Cláusulas contractuales tipo [COMPLETAR: verificar en su DPA] | https://supabase.com/legal/dpa |
| Vercel Inc. (EE. UU.) | Alojamiento y ejecución de la web | Funciones en `fra1`, Fráncfort (`apps/web/vercel.json`) | Cláusulas contractuales tipo de 2021 (Decisión 2021/914), Schedule 3 de su DPA. **El DPA solo cubre Pro y Enterprise** (§1) | https://vercel.com/legal/dpa |
| Resend (EE. UU.) | Correos de acceso y de citas | Envío desde Irlanda (eu-west-1); datos de la cuenta y registros en EE. UU. | Cláusulas contractuales tipo y Marco de Privacidad de Datos UE-EE. UU. (ADR 0004) | https://resend.com/legal/dpa |
| GitHub, Inc. (EE. UU.) | Código y CI. No trata datos personales de clientes: la CI usa datos inventados (`@example.com`) | — | — | — |

## A. Cuentas de los salones y de su equipo (Cortame responsable)

| Campo | Contenido |
|---|---|
| Finalidad | Dar acceso al panel, prestar el servicio de agenda y enviar los correos de acceso (ADR 0004, 0015, 0016) |
| Base jurídica | Ejecución del contrato (art. 6.1.b) |
| Personas | Propietarios, profesionales y recepción de los salones |
| Datos | Email; contraseña cifrada por Supabase Auth; factor TOTP si se activa la MFA (`auth.mfa_factors`); pertenencias y rol (`public.memberships`); nombre en la ficha (`public.staff`); invitaciones con email, ficha y fechas (`public.staff_invitations`); aceptación del contrato con versión, persona y fecha (`public.processing_agreements`); si la persona activa los avisos, dirección (endpoint) y claves de cifrado de cada dispositivo, con su cuenta e idioma (`public.push_subscriptions`, ADR 0022); registro de actividad del salón: id de la cuenta que actuó, acción y hora, sin datos de clientes (`public.audit_log`, ADR 0023); lotes de importación con cuenta, fecha y número de clientes y citas creados, sin datos de clientes (`public.import_batches`, ADR 0023); petición de baja del salón con la cuenta que la pidió, los días de espera y las fechas (`public.salon_deletions`, mientras dure la espera); justificante de baja sin datos personales: fechas, estado, número de fichas, citas, servicios y profesionales, referencia SHA-256 del salón y huella (`public.deletion_receipts`, ADR 0023) |
| Destinatarios | Supabase y Resend como encargados. Los avisos pasan por el servicio de avisos del navegador de cada persona (Google, Apple o Mozilla), cifrados de extremo a extremo (RFC 8291) y sin nombre ni teléfono del cliente. Ninguna cesión |
| Transferencias | Ver la tabla de proveedores |
| Plazo | Mientras la cuenta esté activa. Baja: borrado en 30 días, bloqueando lo que obligue la ley (LOPDGDD art. 32). Invitaciones: 7 días como máximo (disparador de `staff_invitations`). Aceptaciones del contrato: mientras exista el salón (prueba de cumplimiento, art. 5.2). Justificante de baja: se conserva sin límite porque no contiene datos personales (sirve para demostrar el borrado, art. 5.2). Registro de actividad: mientras exista el salón, inmutable, para poder demostrar quién hizo qué (RNF-40, art. 5.2 y 32). Dispositivos de avisos: hasta que la persona los desactiva, hasta que el servicio de avisos responde 404 o 410 (se borran al momento) o hasta la baja de la cuenta (borrado en cascada) |
| Medidas | Ver "Medidas de seguridad" |

## B. Datos del salón (Cortame responsable)

| Campo | Contenido |
|---|---|
| Finalidad | Publicar la página de reservas y el buscador opcional (RF-3D) |
| Base jurídica | Ejecución del contrato (art. 6.1.b) |
| Personas | Titulares de los salones (si son autónomos, sus datos de contacto son personales) |
| Datos | Nombre, dirección de la página, teléfono, dirección postal, zona horaria, idioma, si sale en el buscador (`public.salons`); servicios, horarios, cierres y ausencias (solo fechas, sin motivo: `public.time_off`) |
| Destinatarios | Público: nombre, dirección, teléfono, servicios y huecos libres en la página de reservas. Proveedores como encargados |
| Plazo | Mientras la cuenta esté activa; borrado en 30 días tras la baja |

## C. Seguridad de la web (Cortame responsable)

| Campo | Contenido |
|---|---|
| Finalidad | Frenar abusos en la reserva pública (RNF-22) y mantener la web |
| Base jurídica | Interés legítimo en la seguridad de la red y de la información (art. 6.1.f y considerando 49) [COMPLETAR: el jurista valora si hace falta un análisis de ponderación escrito] |
| Personas | Visitantes de la web |
| Datos | Clave HMAC de la IP con un secreto del servidor y contador por ventana (`app.rate_limit_hits`); la IP no se guarda en claro. Registros técnicos de peticiones de Vercel y Supabase |
| Plazo | `rate_limit_hits`: se descarta al cabo de 1 día (limpieza en `public.hit_rate_limit`). Registros de los proveedores: [COMPLETAR: verificar los plazos de retención de Vercel y Supabase en sus planes] |
| Cookies | Técnicas y propias, solo al entrar en una cuenta: `sb-…-auth-token` y `sb-…-auth-token-code-verifier`, de sesión. Con «Recordarme en este dispositivo» (consentimiento), duran 400 días y se añade `cortame_recordar`. Ninguna para quien solo mira o reserva (ADR 0018) |

## D. Clientes de los salones (Cortame encargado, art. 30.2)

| Campo | Contenido |
|---|---|
| Responsables | Cada salón que acepta el contrato de encargo (`public.processing_agreements`) |
| Categorías de tratamiento | Guardar citas, mostrar huecos, enviar los correos de las citas con su `.ics` (RF-34), gestión de la cita por enlace (RF-35), asistencia (RF-26), fichas de cliente y atención de derechos de acceso, rectificación, supresión y portabilidad (RF-24, RF-60) |
| Personas | Clientes de los salones |
| Datos | Nombre, móvil E.164, email opcional, idioma (`public.clients`); notas privadas del salón (`clients.notes`) y notas técnicas con fecha (`public.client_notes`, texto libre: no deben incluir datos de salud); citas con servicio, profesional, horas, estado, origen, llegada, cancelación y fecha de aceptación de la información de privacidad (`public.appointments`, `appointment_items`, `appointment_segments`); resumen SHA-256 del enlace de gestión (nunca el enlace en claro). Sin fecha de nacimiento ni datos de salud (RNF-50) |
| Subencargados | Supabase, Vercel, Resend (tabla de proveedores) |
| Transferencias | Ver la tabla de proveedores |
| Plazo (instrucción del salón, cláusula 9 del contrato) | Cliente sin ninguna cita en 24 meses: borrado con su historial por `app.purge_inactive_clients()` cada día. Baja del salón: borrado en 30 días (en cascada al borrar el salón). Supresión a petición del cliente: `public.erase_client()` anonimiza la ficha y sus citas pasadas al momento (ADR 0021). Copias de seguridad: Supabase Free no hace copias automáticas (https://supabase.com/kb/faqs/platform/free-plan-backups) |

## Medidas de seguridad (art. 32)

- RLS en todas las tablas de `public`, con tests pgTAP de acceso cruzado en cada PR (`supabase/tests/`).
- Funciones `security definer` con `search_path = ''`.
- MFA disponible para propietarios y exigida para algunas acciones si está activada (ADR 0007).
- Enlaces de gestión de cita de 256 bits; en la base de datos solo su hash.
- Claves secretas solo en el servidor; nada de datos personales en logs ni errores (RNF-41).
- Cabeceras de seguridad y CSP con nonce (`apps/web/server/security/headers.ts`); fuentes autoalojadas, sin recursos de terceros en el navegador.
- Minimización: solo lo necesario para la cita.
- Datos alojados en la UE (Fráncfort).
- Gestión de brechas: notificar al salón en menos de 48 h (contrato, cláusula 8) y a la AEPD en 72 h cuando proceda (art. 33, RNF-43). [COMPLETAR: procedimiento escrito de brechas]

## Evaluación de impacto (art. 35)

No parece obligatoria: no hay datos de categorías especiales, ni perfiles, ni tratamiento a gran escala, ni seguimiento sistemático. [COMPLETAR: el jurista lo confirma con la lista de tratamientos que requieren EIPD de la AEPD.]
