# ADR 0001 · Stack: Next.js (web) + Expo (móvil) en un monorepo

Fecha: 2026-11-29 · Estado: aceptada

## Contexto
Cortame necesita web (páginas públicas que posicionen en buscadores, reserva sin instalar nada, panel del salón) y app móvil en iOS y Android. El equipo es una persona más Claude Code, así que el coste de mantenimiento pesa tanto como el de desarrollo.

## Opciones evaluadas
| | A · Next.js + Capacitor | B · Solo Expo (web + móvil) | **C · Next.js + Expo en monorepo** |
|---|---|---|---|
| SEO y páginas públicas | Bueno solo con exportación estática, que impide SSR y Server Actions | Correcto, pero inferior a Next.js | **Excelente** |
| App nativa | WebView; riesgo de rechazo en Apple por la guía 4.2 ("más que una web reempaquetada") | Nativa | **Nativa** |
| Push, sin conexión, widgets | Limitado | Completo | **Completo** |
| Código compartido | Total | Total | Lógica, tipos, validación, i18n y tokens; la interfaz se hace dos veces |
| Coste de mantenimiento | Bajo | Bajo | Medio |
| Encaje con el producto | Malo para la app | Malo para el marketplace futuro | **Bueno para ambos** |

## Decisión
Opción C. Next.js 16 para la web y Expo para la app del salón, en un monorepo pnpm + Turborepo, compartiendo `packages/core`, `db`, `i18n` y `tokens`.

## Consecuencias
- La interfaz móvil se construye aparte. Para contenerlo, la app de Fase 1b cubre solo lo que el salón usa con el móvil en la mano: agenda del día, modo silla, avisos y push. La configuración del salón sigue en la web.
- La app aporta funciones nativas reales (push, sin conexión, accesos rápidos, hápticos), lo que reduce el riesgo de rechazo por la guía 4.2 de Apple.
- La web arranca primero; la app se construye cuando la beta valide el producto.
- **Passkeys:** la API de Supabase Auth es experimental. Se activan detrás de una bandera; enlace mágico + MFA TOTP es el método estable.
- **Google Play:** una cuenta personal nueva exige un test cerrado de 12 testers durante 14 días; una cuenta de organización está exenta. Decidir la forma jurídica antes de crear la cuenta.
- **Vercel:** el plan Hobby no admite uso comercial; pasar a Pro antes de cobrar a salones o valorar Cloudflare.

## Revisar si
- Expo Router mejora lo bastante su renderizado web para unificar todo en una base (opción B).
- El coste de Vercel Pro deja de compensar frente a Cloudflare.
