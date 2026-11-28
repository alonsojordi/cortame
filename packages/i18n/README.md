# @cortame/i18n

Textos de interfaz y metadatos de idioma. Cada persona elige su idioma.

## Política

- `es` es el idioma fuente y el de por defecto.
- `ca` es nativo: se escribe como lo diría un hablante, no se traduce palabra por palabra.
- `en`, `de`, `ar` (y los que vengan) son traducción automática hecha en tiempo de desarrollo, nunca en el navegador de la persona usuaria. Llevan `quality: "machine"` en `LOCALE_META` hasta que los revise una persona; entonces pasan a `"native"`.
- `ar` es RTL (`dir: "rtl"`); la interfaz debe usar propiedades lógicas de CSS.

## Añadir un idioma

1. Añade el código a `LOCALES` en `src/locales.ts` y su entrada en `LOCALE_META` (endónimo, `dir`, `quality`).
2. Crea `messages/<código>.json` con exactamente las mismas claves que `messages/es.json`.
3. Añade su carga en el mapa de `src/index.ts`.
4. Ejecuta `pnpm --filter @cortame/i18n test`: comprueba claves, argumentos ICU y valores vacíos.
