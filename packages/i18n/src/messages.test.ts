import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_LOCALE, LOCALES, LOCALE_META, getDirection, isLocale } from "./locales";

const dir = join(import.meta.dirname, "..", "messages");

function load(locale: string): unknown {
  return JSON.parse(readFileSync(join(dir, `${locale}.json`), "utf8"));
}

function flatten(value: unknown, prefix = ""): Record<string, string> {
  if (typeof value === "string") return { [prefix]: value };
  if (typeof value !== "object" || value === null) {
    throw new Error(`Valor no válido en ${prefix}`);
  }
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(value)) {
    Object.assign(out, flatten(v, prefix ? `${prefix}.${k}` : k));
  }
  return out;
}

function args(text: string): string[] {
  return [...text.matchAll(/\{\s*([A-Za-z_]\w*)/g)].map((m) => m[1] ?? "").sort();
}

const source = flatten(load(DEFAULT_LOCALE));

describe("mensajes", () => {
  it("cada idioma tiene su JSON y viceversa", () => {
    const files = readdirSync(dir)
      .filter((f) => f.endsWith(".json"))
      .map((f) => f.replace(/\.json$/, ""))
      .sort();
    expect(files).toEqual([...LOCALES].sort());
  });

  describe.each(LOCALES)("%s", (locale) => {
    const flat = flatten(load(locale));

    it("tiene las mismas claves que es", () => {
      expect(Object.keys(flat).sort()).toEqual(Object.keys(source).sort());
    });

    it("coinciden los argumentos ICU", () => {
      for (const [key, text] of Object.entries(source)) {
        expect(args(flat[key] ?? ""), key).toEqual(args(text));
      }
    });

    it("no tiene valores vacíos", () => {
      for (const [key, text] of Object.entries(flat)) {
        expect(text.trim(), key).not.toBe("");
      }
    });
  });

  it("solo ar es rtl", () => {
    for (const locale of LOCALES) {
      expect(getDirection(locale)).toBe(locale === "ar" ? "rtl" : "ltr");
      expect(LOCALE_META[locale].dir).toBe(getDirection(locale));
    }
  });

  it("isLocale discrimina", () => {
    expect(isLocale("ca")).toBe(true);
    expect(isLocale("fr")).toBe(false);
  });
});
