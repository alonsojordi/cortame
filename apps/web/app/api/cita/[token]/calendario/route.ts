import { DEFAULT_LOCALE, isLocale } from "@cortame/i18n/locales";
import { serverEnv } from "@/server/env";
import { appointmentIcs } from "@/server/manage/calendar";
import { getManagedAppointment } from "@/server/manage/queries";

/**
 * «Añadir al calendario» desde la página de la cita (RF-34). Sin sesión: la llave es el token
 * del enlace de gestión, igual que la propia página. Solo para citas que aún están por venir;
 * una cancelada, pasada o inexistente es un 404, sin distinguir cuál.
 */
export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const appointment = await getManagedAppointment(token);
  if (!appointment || (appointment.state !== "active" && appointment.state !== "locked")) {
    return new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  }
  const lang = new URL(request.url).searchParams.get("lang") ?? "";
  const ics = appointmentIcs(
    appointment,
    token,
    isLocale(lang) ? lang : DEFAULT_LOCALE,
    serverEnv().SITE_URL,
  );
  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="cita.ics"',
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
