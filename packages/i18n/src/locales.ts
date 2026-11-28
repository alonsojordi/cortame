export const LOCALES = ["es", "ca", "en", "de", "ar"] as const;

export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "es";

export type Direction = "ltr" | "rtl";
export type Quality = "source" | "native" | "machine";

export interface LocaleMeta {
  nativeName: string;
  dir: Direction;
  quality: Quality;
}

export const LOCALE_META: Record<Locale, LocaleMeta> = {
  es: { nativeName: "Español", dir: "ltr", quality: "source" },
  ca: { nativeName: "Català", dir: "ltr", quality: "native" },
  en: { nativeName: "English", dir: "ltr", quality: "machine" },
  de: { nativeName: "Deutsch", dir: "ltr", quality: "machine" },
  ar: { nativeName: "العربية", dir: "rtl", quality: "machine" },
};

export function isLocale(value: string): value is Locale {
  return (LOCALES as readonly string[]).includes(value);
}

export function getDirection(locale: Locale): Direction {
  return LOCALE_META[locale].dir;
}
