/** Un bloque de texto legal: un párrafo o una lista. */
export type LegalBlock = string | { readonly list: readonly string[] };

export interface LegalSection {
  readonly heading: string;
  readonly content: readonly LegalBlock[];
}

export interface LegalDocument {
  readonly title: string;
  /** Resumen en lenguaje sencillo, antes del texto completo. */
  readonly intro: string;
  readonly sections: readonly LegalSection[];
}

export const LEGAL_DOCUMENT_IDS = [
  "privacy",
  "legalNotice",
  "cookies",
  "accessibility",
  "processingAgreement",
] as const;

export type LegalDocumentId = (typeof LEGAL_DOCUMENT_IDS)[number];

export type LegalTexts = Readonly<Record<LegalDocumentId, LegalDocument>>;

/** Lo que falta por rellenar con los datos de Jordi. Nunca se inventa. */
export const TO_COMPLETE = "[COMPLETAR";
