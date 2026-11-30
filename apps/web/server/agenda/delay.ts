import { Temporal } from "@cortame/core";
import type { AgendaAppointment } from "./queries";

/** Minutos de retraso que se pueden elegir (RF-27). */
export const DELAY_MINUTES = [10, 15, 30] as const;
export type DelayMinutes = (typeof DELAY_MINUTES)[number];

export function parseDelay(value: string | undefined): DelayMinutes | null {
  const n = Number(value);
  return DELAY_MINUTES.find((m) => m === n) ?? null;
}

/**
 * Citas a las que afecta un retraso: las que aún no han empezado hoy y la que está en
 * curso, de los profesionales elegidos, sin las ya marcadas como no presentado.
 */
export function delayedAppointments(
  appointments: readonly AgendaAppointment[],
  staffIds: ReadonlySet<string>,
  now: Temporal.Instant,
): AgendaAppointment[] {
  return appointments
    .filter(
      (a) =>
        staffIds.has(a.staffId) &&
        (a.status === "confirmed" || a.status === "pending") &&
        a.arrivedAt === null &&
        Temporal.Instant.compare(a.end, now) > 0,
    )
    .sort((a, b) => Temporal.Instant.compare(a.start, b.start));
}

/**
 * Enlaces para avisar desde el móvil del salón, con el texto ya escrito y sin coste:
 * "clic para chatear" de WhatsApp (https://faq.whatsapp.com/5913398998672934) y el
 * esquema sms: (RFC 5724). El número va en E.164; wa.me lo quiere sin el "+".
 */
export function messageLinks(phone: string, text: string): { whatsapp: string; sms: string } {
  const body = encodeURIComponent(text);
  return {
    whatsapp: `https://wa.me/${phone.replace(/^\+/, "")}?text=${body}`,
    sms: `sms:${phone}?body=${body}`,
  };
}
