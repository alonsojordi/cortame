# ADR 0030 · Ajustes de la plataforma en /admin

Fecha: 2026-12-05 · Estado: aceptada · Requisitos: RNF-01, RNF-41; amplía el ADR 0006

## Contexto
Algunos ajustes de la web estaban como variables de Vercel aunque no son secretos (por ejemplo `WHATSAPP_REMINDERS`). Cambiarlos obliga a entrar en Vercel y redesplegar. Jordi aprobó (2026-12-05) un lugar dentro de la zona de administración oculta para cambiarlos.

## Decisión
- **Tabla `app.platform_settings`**, una sola fila, en el esquema `app` (no expuesto por la API). RLS activada y sin permisos para `anon` ni `authenticated`.
- **Lectura**: `public.get_platform_settings()` (`security definer`, `search_path = ''`), accesible a todos porque solo devuelve ajustes no secretos. Si falla o no hay fila, la web usa la variable de entorno anterior como valor de reserva.
- **Escritura**: `public.set_platform_settings(...)`, ejecutable solo por `service_role`. La base de datos no sabe quién es administrador (ADR 0006: `PLATFORM_ADMIN_EMAILS`), así que la Server Action `savePlatformSettings` comprueba antes sesión, correo y MFA (`requirePlatformAdmin`), valida con Zod y llama con la clave secreta.
- **Primer ajuste**: recordatorios de WhatsApp en «Tus datos» (sustituye a `WHATSAPP_REMINDERS`, que queda de valor de reserva).
- **Los secretos siguen en Vercel** (claves de Supabase, VAPID, Google…): guardarlos en la base de datos ampliaría el daño de una fuga (OWASP Secrets Management Cheat Sheet).

## Pendiente
- Registro de auditoría de plataforma: `audit_log` exige `salon_id`. Se valorará al añadir más ajustes.
- Textos editables y más interruptores: se añaden como columnas nuevas cuando haga falta, sin inventar un sistema genérico.
