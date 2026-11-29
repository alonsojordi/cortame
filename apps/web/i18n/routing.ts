import { DEFAULT_LOCALE, LOCALES } from "@cortame/i18n";
import { defineRouting } from "next-intl/routing";

/**
 * Castellano sin prefijo; el resto de idiomas con prefijo (/ca, /en, /de, /ar).
 * La elección de la persona se recuerda en la cookie técnica NEXT_LOCALE.
 * Ver ADR 0002.
 */
export const routing = defineRouting({
  locales: LOCALES,
  defaultLocale: DEFAULT_LOCALE,
  localePrefix: "as-needed",
});
