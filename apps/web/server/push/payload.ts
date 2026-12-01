import type { Locale, Messages } from "@cortame/i18n";
import { createTranslator } from "next-intl";

export type PushKind = "booked" | "cancelled" | "test";

export interface PushPayload {
  title: string;
  body: string;
  /** Dirección a la que lleva el aviso al tocarlo (siempre dentro de la web). */
  url: string;
  /** Avisos del mismo tipo y cita se sustituyen entre sí en vez de apilarse. */
  tag: string;
}

export interface PushFacts {
  salonName: string;
  dateLabel: string;
  timeLabel: string;
  serviceName: string;
  url: string;
  tag: string;
}

/**
 * Texto del aviso en el idioma del dispositivo (RF-44). Solo lleva el salón, el día, la hora
 * y el servicio: nunca el nombre ni el teléfono del cliente (RNF-41, RGPD art. 5.1.c), porque
 * el aviso pasa por el servicio de notificaciones de Apple, Google o Mozilla y se ve con el
 * móvil bloqueado.
 */
export function buildPushPayload(
  kind: PushKind,
  locale: Locale,
  messages: Messages,
  facts: PushFacts,
): PushPayload {
  const t = createTranslator({ locale, messages, namespace: "push" });
  if (kind === "test") {
    return { title: t("testTitle"), body: t("testBody"), url: facts.url, tag: facts.tag };
  }
  const title =
    kind === "booked"
      ? t("newTitle", { salon: facts.salonName })
      : t("cancelledTitle", { salon: facts.salonName });
  const body = t("body", {
    date: facts.dateLabel,
    time: facts.timeLabel,
    service: facts.serviceName,
  });
  return { title, body, url: facts.url, tag: facts.tag };
}
