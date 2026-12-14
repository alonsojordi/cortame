import { describe, expect, it } from "vitest";
import { splitDigits } from "./numeric-split";

describe("splitDigits", () => {
  it("separa el número de la calle y el código postal", () => {
    expect(splitDigits("Carrer Major 12, 08001 Barcelona")).toEqual([
      { text: "Carrer Major ", digits: false },
      { text: "12", digits: true },
      { text: ", ", digits: false },
      { text: "08001", digits: true },
      { text: " Barcelona", digits: false },
    ]);
  });

  it("deja un texto sin cifras como está", () => {
    expect(splitDigits("Plaza Mayor")).toEqual([{ text: "Plaza Mayor", digits: false }]);
  });

  it("junta cifras con separadores de un teléfono o un precio", () => {
    expect(splitDigits("600 11 22 33")).toEqual([{ text: "600 11 22 33", digits: true }]);
    expect(splitDigits("12,50 €")).toEqual([
      { text: "12,50", digits: true },
      { text: " €", digits: false },
    ]);
  });
});
