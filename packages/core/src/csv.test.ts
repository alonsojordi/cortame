import { describe, expect, it } from "vitest";
import { CSV_BOM, neutralizeFormula, toCsv } from "./csv";

describe("neutralizeFormula", () => {
  it("antepone una comilla a lo que Excel ejecutaría como fórmula", () => {
    for (const value of ["=1+1", "+SUMA(A1)", "-2+3", "@SUMA(A1)", "\tcmd", "\rcmd"]) {
      expect(neutralizeFormula(value), JSON.stringify(value)).toBe(`'${value}`);
    }
    expect(neutralizeFormula('=HYPERLINK("http://x","clic")')).toBe(
      `'=HYPERLINK("http://x","clic")`,
    );
  });

  it("no toca el texto normal ni un móvil en formato E.164", () => {
    for (const value of ["Ana Soler", "Corte 10 € (de -5 a +5)", "+34600111222", "", "a=b"]) {
      expect(neutralizeFormula(value)).toBe(value);
    }
  });

  it("sí toca lo que empieza por + pero no es un móvil", () => {
    expect(neutralizeFormula("+34 600 111 222")).toBe("'+34 600 111 222");
    expect(neutralizeFormula("+1+1")).toBe("'+1+1");
  });
});

describe("toCsv", () => {
  it("empieza por el BOM de UTF-8 y usa CRLF", () => {
    const csv = toCsv(["nombre", "móvil"], [["Ángela Peña", "+34600111222"]]);
    expect(csv.startsWith(CSV_BOM)).toBe(true);
    expect(csv).toBe(`${CSV_BOM}nombre,móvil\r\nÁngela Peña,+34600111222\r\n`);
  });

  it("entrecomilla comas, comillas y saltos de línea", () => {
    const csv = toCsv(["a"], [['dice "hola", adiós'], ["línea 1\nlínea 2"]]);
    expect(csv).toBe(`${CSV_BOM}a\r\n"dice ""hola"", adiós"\r\n"línea 1\nlínea 2"\r\n`);
  });

  it("deja vacíos null y undefined, y no toca los números", () => {
    expect(toCsv(["a", "b", "c", "d"], [[null, undefined, -3, true]])).toBe(
      `${CSV_BOM}a,b,c,d\r\n,,-3,true\r\n`,
    );
  });

  it("neutraliza las fórmulas también dentro de un campo entrecomillado", () => {
    expect(toCsv(["a"], [["=A1,B1"]])).toBe(`${CSV_BOM}a\r\n"'=A1,B1"\r\n`);
  });
});
