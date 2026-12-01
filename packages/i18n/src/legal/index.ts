import type { Locale } from "../locales";
import { legalCa } from "./ca";
import { legalEs } from "./es";
import type { LegalDocument, LegalDocumentId, LegalTexts } from "./types";

export * from "./types";

/** Fecha de la versión vigente de los textos legales. */
export const LEGAL_UPDATED_ON = "2026-12-01";

/**
 * Idiomas con textos legales propios. Los textos legales no se traducen de forma automática:
 * en el resto de idiomas se muestra la versión en castellano, con un aviso (ADR 0018).
 */
export const LEGAL_LOCALES = ["es", "ca"] as const;
export type LegalLocale = (typeof LEGAL_LOCALES)[number];

const TEXTS: Readonly<Record<LegalLocale, LegalTexts>> = { es: legalEs, ca: legalCa };

export function legalLocaleFor(locale: Locale): LegalLocale {
  return locale === "ca" ? "ca" : "es";
}

export interface ResolvedLegalDocument {
  document: LegalDocument;
  /** Idioma del texto mostrado, para el atributo lang. */
  language: LegalLocale;
  /** true si el texto no está en el idioma pedido. */
  fallback: boolean;
}

export function getLegalDocument(locale: Locale, id: LegalDocumentId): ResolvedLegalDocument {
  const language = legalLocaleFor(locale);
  return { document: TEXTS[language][id], language, fallback: language !== locale };
}
