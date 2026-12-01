import { describe, expect, it } from "vitest";
import { formatLegalDate } from "./format";

describe("formatLegalDate", () => {
  it("escribe la fecha de la versión en el idioma de la página", () => {
    expect(formatLegalDate("es")).toBe("1 de diciembre de 2026");
    expect(formatLegalDate("ca")).toBe("1 de desembre del 2026");
    expect(formatLegalDate("en")).toBe("December 1, 2026");
  });
});
