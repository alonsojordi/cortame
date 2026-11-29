# ADR 0002 · Autenticación con enlace mágico e idiomas extensibles

Fecha: 2026-11-28 · Estado: aceptada

## 1. Autenticación

### Contexto

RF-01 y RNF-01 daban las passkeys como método preferente, mientras que el ADR 0001 y `03-arquitectura.md` las dejan detrás de una bandera porque su API en Supabase Auth sigue siendo experimental. Jordi pide enlace mágico.

### Decisión

- El método estable es el **enlace mágico** de Supabase Auth (`signInWithOtp` + `verifyOtp` con `token_hash`, según la guía oficial de autenticación en servidor para Next.js).
- El enlace es de un solo uso y caduca a los **10 minutos** (`otp_expiry = 600`).
- Respuesta idéntica exista o no la cuenta (RNF-02, sin enumeración).
- La sesión va en cookies HttpOnly gestionadas por `@supabase/ssr` y se refresca en `proxy.ts` (RNF-03). En servidor se usa `getClaims()` y nunca `getSession()`.
- Las **passkeys** pasan a prioridad S, detrás de una bandera, hasta que Supabase las declare estables.
- La **MFA TOTP obligatoria para propietarios** se implementa en la iteración 1, junto con el alta del salón. Hasta entonces no existe ningún propietario real.

### Consecuencias

- Se actualizan RF-01 y RNF-01 en `02-requisitos.md`.
- Riesgo conocido: algunos filtros de correo abren los enlaces para analizarlos y pueden gastar el token antes que la persona. Si ocurre en la beta, la página `/auth/confirm` pedirá un clic de confirmación (POST) antes de canjear el token.

## 2. Idiomas

### Contexto

Jordi quiere que cada persona elija su idioma y que, además de castellano y catalán, haya otros como inglés, alemán o árabe. Le basta con una traducción automática "tipo Google".

### Opciones evaluadas

|                   | A · Widget de Google Translate en el navegador                                                                                                                                                                           | **B · Traducción automática en desarrollo, versionada en el repo**            |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| Privacidad (RGPD) | El navegador envía a Google el texto de la página, que en el panel incluye datos personales de clientes (nombres, teléfonos, notas). Sería una comunicación de datos a un tercero sin contrato de encargo (art. 28 RGPD) | Solo se traducen los textos de la interfaz, que no contienen datos personales |
| RNF-24 y CSP      | Exige cargar scripts y estilos de terceros, lo que rompe la CSP estricta                                                                                                                                                 | Todo se sirve desde nuestro dominio                                           |
| Calidad           | Traduce también nombres de servicios, horas y botones sin contexto; el resultado cambia sin control                                                                                                                      | Revisable, con mensajes ICU (plurales, género) y pruebas de paridad           |
| Rendimiento       | Script externo y repintado tras cargar                                                                                                                                                                                   | Sin coste en el navegador                                                     |

### Decisión

Opción B.

- `packages/i18n` define la lista de idiomas (`LOCALES`) con su nombre nativo, dirección (`ltr`/`rtl`) y calidad (`source`, `native`, `machine`). Añadir un idioma es añadir una entrada y un JSON.
- El castellano es el idioma fuente y el catalán se escribe de forma nativa. El resto (de momento `en`, `de` y `ar`) es traducción automática, se marca como `machine` y muestra el aviso "Traducción automática" hasta que una persona la revise.
- Las traducciones se generan en desarrollo y se guardan en el repo. Cuando el volumen lo justifique, un script `pnpm i18n:translate` usará una API con región UE y DPA (candidata: DeepL API Pro, con sede en Alemania) solo sobre los textos de interfaz. El script y la clave quedan pendientes de su propia iteración.
- URLs: el castellano va sin prefijo y el resto con prefijo (`/ca`, `/en`, `/de`, `/ar`), mediante `next-intl` con `localePrefix: "as-needed"`. Es bueno para SEO y deja compartir un enlace en un idioma concreto. La elección se recuerda en la cookie técnica `NEXT_LOCALE`, que la propia persona solicita y que, por tanto, no necesita consentimiento (art. 22.2 LSSI-CE). **Actualizado por el ADR 0011:** el idioma lo decide solo la URL; sin prefijo, siempre castellano.
- RTL: `<html dir>` sale de `LOCALE_META`, y el CSS usa propiedades lógicas (`margin-inline`, `inset-inline-start`, `border-inline-start`).
- Barlow Condensed y Atkinson Hyperlegible Next no incluyen alfabeto árabe. En `ar` el navegador usa la fuente del sistema hasta que elijamos una fuente árabe con licencia abierta y la autoalojemos.

### Consecuencias

- RF-50 se amplía y RF-52 pasa a Fase 1 en modo "traducción automática". Los emails (RF-42) seguirán el mismo catálogo.
- La estructura de `apps/web/app` pasa a colgar de `app/[locale]/`. Se actualiza `03-arquitectura.md`.
- Cada PR que añada textos debe añadirlos a todos los JSON: la prueba de paridad de claves falla si no.
