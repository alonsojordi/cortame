# ADR 0004 · Correos de acceso con el Send Email Hook de Supabase

Fecha: 2026-11-29 · Estado: aceptada

## Contexto
El correo del enlace mágico llegaba en inglés en staging. Cada persona elige su idioma en la web (ADR 0002, RF-52) y el correo debe respetarlo.

- Las plantillas de Supabase Auth son una por tipo de correo, sin variantes por idioma.
- En el plan gratuito, Supabase no permite cambiarlas sin un SMTP propio. Así lo devuelve `config push`: "Email template modification is not available for free tier projects using the default email provider".
- El SMTP por defecto solo entrega a miembros del equipo del proyecto y envía 2 mensajes por hora (https://supabase.com/docs/guides/auth/auth-smtp).

## Decisión
Los correos de Auth los envía el **Send Email Hook** (https://supabase.com/docs/guides/auth/auth-hooks/send-email-hook). Está disponible en el plan Free y, con él activo, Supabase no usa SMTP.

- **Función** `supabase/functions/send-email` (Edge Function, Frankfurt en staging).
  - Comprueba la firma Standard Webhooks y arma el correo con `@cortame/email`.
  - Lo envía con Resend si existe `RESEND_API_KEY`. En local y en la CI lo envía a Mailpit.
- **Idioma.** La web manda el idioma elegido en `redirect_to` (`/auth/confirm?locale=ca`).
  - El hook lo usa para el correo y `/auth/confirm` vuelve a la web en ese idioma.
  - Si falta, se usa el idioma guardado al crear la cuenta. Si tampoco existe, se usa es.
- **Textos.** Salen de `packages/i18n` (`email.login`), con las mismas pruebas de paridad que la web. En los idiomas de traducción automática el correo incluye el aviso correspondiente.
- **Sin dependencias de npm en la función.**
  - La firma se verifica con Web Crypto. La implementación da el mismo resultado que la librería oficial `standardwebhooks`, comprobado al escribirla.
  - La carga se valida a mano. La función arranca sin descargar paquetes.
- **Despliegue.** El workflow `supabase-staging` copia el código compartido dentro de la carpeta de la función (`supabase/scripts/vendor-send-email.sh`). Después guarda sus secretos y la despliega antes de `config push`.
  - El secreto del hook es aleatorio en cada despliegue.
  - Sin `RESEND_API_KEY`, el hook queda desactivado y staging sigue con el correo por defecto de Supabase.

## Alternativas descartadas
- **Plantilla única bilingüe.** No escala a N idiomas y el plan gratuito tampoco permite cambiarla.
- **SMTP propio con plantillas de Supabase.** Seguiría siendo una plantilla por tipo de correo, sin idiomas.
- **Ruta en Next.js como hook.** Las previews de Vercel están protegidas con inicio de sesión, así que Supabase no podría llamarla sin un bypass. Además mezclaría entornos.

## Consecuencias
- Cada nuevo tipo de correo de Auth necesita su render y sus textos. Hoy solo se admiten los de acceso: `magiclink`, `signup` y `email`. Los demás tipos fallan de forma visible, sin enviar nada.
- **RGPD.** Resend es encargado del tratamiento.
  - Tiene DPA con cláusulas contractuales tipo y se acoge al EU-U.S. Data Privacy Framework (https://resend.com/legal/dpa).
  - Se puede elegir la región de envío Irlanda (eu-west-1), pero los datos de la cuenta y los registros se guardan en EE. UU. (https://resend.com/docs/dashboard/domains/regions).
  - Hay que reflejarlo en el registro de tratamientos y en la política de privacidad antes del lanzamiento.
- **Límites del plan gratuito de Resend:** 3.000 correos al mes, 100 al día y 3 dominios (https://resend.com/pricing). Para enviar a cualquier dirección hay que verificar un dominio propio.
