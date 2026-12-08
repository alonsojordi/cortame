import type { Locale } from "./locales";

export * from "./locales";
export * from "./numbers";

import type esMessages from "../messages/es.json";

export type Messages = typeof esMessages;

const loaders: Record<Locale, () => Promise<{ default: Messages }>> = {
  es: () => import("../messages/es.json"),
  ca: () => import("../messages/ca.json"),
  en: () => import("../messages/en.json"),
  de: () => import("../messages/de.json"),
  ar: () => import("../messages/ar.json"),
};

export async function loadMessages(locale: Locale): Promise<Messages> {
  return (await loaders[locale]()).default;
}
