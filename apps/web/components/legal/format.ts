import { Temporal } from "@cortame/core";
import { LEGAL_UPDATED_ON } from "@cortame/i18n/legal";

/** Fecha de la versión de los textos legales, escrita en el idioma de la página. */
export function formatLegalDate(locale: string): string {
  return Temporal.PlainDate.from(LEGAL_UPDATED_ON).toLocaleString(locale, {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}
