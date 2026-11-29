import { DEFAULT_LOCALE, LOCALES } from "@cortame/i18n";
import { defineRouting } from "next-intl/routing";

/**
 * Castellano sin prefijo; el resto de idiomas con prefijo (/ca, /en, /de, /ar).
 * El idioma sale solo de la URL: sin prefijo siempre es castellano, aunque el navegador pida
 * otro (ADR 0011). Cada persona cambia de idioma con el selector de la cabecera.
 * localeDetection: false desactiva la detección por Accept-Language y por la cookie
 * (https://next-intl.dev/docs/routing/configuration#locale-detection).
 */
export const routing = defineRouting({
  locales: LOCALES,
  defaultLocale: DEFAULT_LOCALE,
  localePrefix: "as-needed",
  localeDetection: false,
});
