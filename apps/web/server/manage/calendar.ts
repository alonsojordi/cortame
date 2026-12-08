import { buildIcs, Temporal } from "@cortame/core";
import { bookingCalendarTexts } from "@cortame/email/booking";
import type { Locale } from "@cortame/i18n/locales";
import { managePath } from "./paths";
import type { ManagedAppointment } from "./queries";

/**
 * Archivo .ics de una cita para «Añadir al calendario» (RF-34). Es el mismo evento que va
 * adjunto al correo (mismo UID y mismos textos), así que si la persona lo añade por las dos
 * vías el calendario no lo duplica. Solo lleva lo que ya ve en la página de su cita.
 */
export function appointmentIcs(
  appointment: ManagedAppointment,
  token: string,
  locale: Locale,
  siteUrl: string,
  now: Temporal.Instant = Temporal.Now.instant(),
): string {
  const actionUrl = new URL(managePath(locale, token), siteUrl).toString();
  const texts = bookingCalendarTexts(locale, {
    salonName: appointment.salon.name,
    serviceName: appointment.serviceName,
    actionUrl,
  });
  return buildIcs({
    uid: `${appointment.id}@cortame`,
    sequence: appointment.sequence,
    method: "PUBLISH",
    start: appointment.startsAt,
    end: appointment.endsAt,
    stamp: now,
    summary: texts.summary,
    location: appointment.salon.address,
    description: texts.description,
    url: actionUrl,
  });
}
