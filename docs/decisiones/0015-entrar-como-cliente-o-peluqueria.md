# ADR 0015 · Entrar como cliente o como peluquería, con contraseña opcional

Fecha: 2026-11-30 · Estado: aceptada · Relacionada: ADR 0002, 0004, 0006, 0007, 0013 · Requisitos: RF-01, RF-33, RNF-01, RNF-02, RNF-20, RNF-41

## Contexto
Jordi pidió que la web de producción tenga dos entradas:
- **"Soy cliente".** Sin enlace mágico, porque esperar un correo hace más lenta la entrada.
- **"Soy peluquería".** Aquí entran el dueño y cada profesional, que ve su propia agenda (los roles y la agenda por profesional ya existen: RF-04, RF-20, `app.can_manage_agenda`). Jordi quiere, además del enlace mágico, entrar con usuario y contraseña, y con la cuenta de Google.

## Decisión
- **El cliente no necesita cuenta.** "Soy cliente" lleva al buscador (ADR 0013) y reserva como siempre, sin registrarse (RF-33). Para ver o cambiar su cita usa el enlace del correo de confirmación (RF-34, RF-35). Así es lo más rápido: no hay correo que esperar ni contraseña que recordar.
- **La peluquería elige cómo entrar:**
  1. **Enlace mágico**, como hasta ahora (ADR 0002).
  2. **Email y contraseña** (`signInWithPassword` de Supabase Auth). Se crea en `/entrar/crear-cuenta`. Supabase envía un correo para confirmar el email, para que nadie pueda registrar el correo de otra persona.
  3. **Google**: en un PR aparte, cuando exista la credencial (ver Consecuencias).
- **Contraseñas.** Al menos 8 caracteres, con letras (a-z) y números (`minimum_password_length` y `password_requirements = letters_digits` en `supabase/config.jsonc`). `passwordSchema` de `@cortame/core` repite la regla en el servidor. Supabase las guarda con bcrypt, que solo tiene en cuenta 72 bytes: por eso el máximo es 72.
- **Sin enumeración de cuentas.** Se muestra el mismo mensaje cuando el email no existe y cuando la contraseña falla. Al crear una cuenta con un email ya usado, o al pedir una contraseña nueva, la respuesta también es la misma (comportamiento de Supabase).
- **"He olvidado la contraseña"** (`resetPasswordForEmail`) envía un enlace que lleva a `/panel/contrasena`. Sirve también para que quien entraba con enlace mágico se ponga una contraseña.
  - Con nuestro Send Email Hook (ADR 0004), el correo es de tipo `recovery`, en el idioma de la persona, y su enlace lleva `type=recovery`.
  - Sin el hook (la plantilla de Supabase, flujo PKCE), el destino viaja como `next=contrasena`.
  - `/auth/confirm` solo admite destinos de una lista cerrada (`authNextSchema`), para que no sirva de redirección abierta.
- **La MFA no cambia** (RNF-01, ADR 0007). Tras la contraseña, el dueño con MFA tiene que verificarla igual que tras el enlace. `/panel/contrasena` también exige la MFA verificada.
- **La administración sigue invisible** (ADR 0006): ni /entrar ni la portada la mencionan.

## Alternativas descartadas
- **Enlace mágico para el cliente.** Lento, como dijo Jordi.
- **Cuenta obligatoria para el cliente.** Va contra la premisa de sencillez y contra la reserva en menos de un minuto (RF-33).
- **Botón de Google con su librería de JavaScript (Google Identity Services).** Carga código de un tercero en el navegador, que el CLAUDE.md prohíbe. Se usará el flujo de redirección de Supabase (`signInWithOAuth`), en el que el navegador solo navega a la página de Google.

## Consecuencias
- Con contraseña hay más riesgo que con el enlace (contraseñas repetidas o filtradas). Se compensa con el mínimo de fuerza, el límite de intentos de Supabase (`auth.rate_limit.sign_in_sign_ups`) y la MFA de los dueños. Supabase puede rechazar contraseñas filtradas, pero solo en el plan Pro: queda anotado en `docs/06`.
- **Google, pendiente de Jordi:** crear en Google Cloud una credencial OAuth gratuita (tipo "Aplicación web") y pegarla en Supabase (Authentication → Providers → Google). Guía oficial: https://supabase.com/docs/guides/auth/social-login/auth-google
- Hasta tener un dominio propio, los correos (confirmación y contraseña nueva) solo llegan a los miembros de la cuenta de Supabase o con Resend a la dirección del dueño (`docs/06`). Para los amigos, en la web de prueba sigue el botón "Activar modo test" (ADR 0012).

## Actualización (2026-12-01)
Jordi pidió que «Soy cliente» y «Buscar mi peluquería» salgan solo en la portada. La página `/entrar` queda solo para peluquerías (dueño y profesionales), así que ya no tiene los dos bloques «Soy cliente» y «Soy peluquería»: solo el enlace por email, la contraseña y crear cuenta. El cliente sigue sin cuenta y llega al buscador desde la portada.
