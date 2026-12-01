import { describe, expect, it } from "vitest";
import { legalCa } from "./ca";
import { legalEs } from "./es";
import { getLegalDocument, LEGAL_DOCUMENT_IDS, TO_COMPLETE, type LegalTexts } from "./index";

/** La forma de un texto: secciones, bloques y elementos de cada lista. */
function shape(texts: LegalTexts) {
  return LEGAL_DOCUMENT_IDS.map((id) =>
    texts[id].sections.map((section) =>
      section.content.map((block) => (typeof block === "string" ? "p" : block.list.length)),
    ),
  );
}

function count(texts: LegalTexts, needle: string): number {
  return JSON.stringify(texts).split(needle).length - 1;
}

describe("textos legales", () => {
  it("castellano y catalán tienen la misma estructura", () => {
    expect(shape(legalCa)).toEqual(shape(legalEs));
  });

  it("los dos dejan los mismos huecos por completar, sin inventar datos", () => {
    expect(count(legalEs, TO_COMPLETE)).toBeGreaterThan(0);
    expect(count(legalCa, TO_COMPLETE)).toBe(count(legalEs, TO_COMPLETE));
  });

  it("citan las mismas normas", () => {
    for (const norm of ["RGPD", "LOPDGDD", "LSSI-CE", "AEPD", "WCAG 2.2"]) {
      expect(count(legalCa, norm), norm).toBe(count(legalEs, norm));
    }
  });

  it("no hay textos vacíos", () => {
    for (const texts of [legalEs, legalCa]) {
      for (const id of LEGAL_DOCUMENT_IDS) {
        const doc = texts[id];
        expect(doc.title.trim()).not.toBe("");
        expect(doc.intro.trim()).not.toBe("");
        for (const section of doc.sections) {
          expect(section.heading.trim()).not.toBe("");
          expect(section.content.length).toBeGreaterThan(0);
        }
      }
    }
  });

  it("los idiomas sin texto propio reciben el castellano y lo indican", () => {
    expect(getLegalDocument("ca", "privacy")).toMatchObject({ language: "ca", fallback: false });
    expect(getLegalDocument("es", "privacy")).toMatchObject({ language: "es", fallback: false });
    for (const locale of ["en", "de", "ar"] as const) {
      const resolved = getLegalDocument(locale, "cookies");
      expect(resolved.language).toBe("es");
      expect(resolved.fallback).toBe(true);
      expect(resolved.document).toBe(legalEs.cookies);
    }
  });
});
