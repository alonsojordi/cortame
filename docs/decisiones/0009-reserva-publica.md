# ADR 0009 · Reserva pública: huecos en el servidor, antibots propio y límite de tasa en Postgres

Fecha: 2026-11-29 · Estado: propuesta · Afecta a: RF-30 a RF-33, RF-37, RNF-22, RNF-23, RNF-24

## Contexto
La primera reserva pública (encargo B) necesita enseñar huecos a quien no tiene cuenta, frenar bots y abusos y no cargar nada de terceros en el navegador. Jordi no quiere planes de pago por ahora. `03-arquitectura.md` §4 proponía un Route Handler para pedir los huecos y "p. ej. ALTCHA" como antibots.

## Decisión
1. **Página en `/s/<enlace-del-salón>`**, aprobada por Jordi el 2026-11-29. No choca con páginas nuestras (`/panel`, `/entrar`, `/ca`...) y no obliga a prohibir nombres de salón.
2. **Los huecos se calculan al pintar la página en el servidor**, no en un Route Handler. Cada paso de la reserva va en la dirección (`?servicio=…&profesional=…&dia=…&hora=…`), así que el botón de volver del móvil funciona y el navegador no necesita JavaScript hasta el formulario de datos. El servidor lee los datos del salón con la clave secreta, porque `anon` no ve nada por RLS, y solo elige columnas sin datos personales: de las citas, qué profesional está ocupado y cuándo.
3. **Antibots: prueba de trabajo propia con el esquema de [ALTCHA](https://altcha.org/docs/)**, sin la librería. El servidor firma con HMAC un desafío `SHA-256(salt + n)` que caduca en 10 minutos. El navegador busca `n` en segundo plano mientras la persona escribe (50.000 intentos como máximo, menos de un segundo en un móvil). Cada desafío vale una vez. Hay además un campo trampa invisible. Son unas 60 líneas con Web Crypto, sin dependencias ni rompecabezas.
4. **Límite de tasa en Postgres** (`public.hit_rate_limit`, ventana fija): 5 reservas cada 10 minutos por IP y 60 por hora por salón. La IP nunca se guarda: solo un HMAC con un secreto de servidor, y las filas se borran al día.
5. **El secreto** de las firmas se deriva de `SUPABASE_SECRET_KEY` (que ya existe en las previews), así no hace falta otra variable.

## Alternativas descartadas
- **Route Handler + cálculo en el navegador.** Más JavaScript y más estados de carga, sin ganar nada para el cliente.
- **Librería `altcha-lib` y su widget.** El widget añade estilos e interfaz propios y crea workers que chocan con la CSP estricta (RNF-21). La v2 de la librería cambió su API hace poco. Para lo que necesitamos, el esquema cabe en un archivo que se puede revisar entero.
- **Turnstile, reCAPTCHA o hCaptcha.** Cargan scripts de terceros en el navegador (RNF-24) y envían datos fuera.
- **Límite de tasa con Redis (Upstash) o el de Vercel.** Son servicios externos o de pago. Postgres basta con el tráfico de un salón pequeño.

## Consecuencias
- Si un día el tráfico lo exige, el límite de tasa puede pasar a un almacén en memoria sin cambiar la Server Action (se anota en `docs/06-limitaciones-y-mejoras.md`).
- La prueba de trabajo frena el envío masivo, no a una persona decidida a reservar a mano: para eso están el límite por IP y por salón.
- La información de privacidad de la reserva es un borrador hasta la revisión legal de la iteración 5.
