import "server-only";
import { buildIcs, Temporal } from "@cortame/core";
import {
  bookingCalendarTexts,
  renderBookingEmail,
  type BookingEmailKind,
} from "@cortame/email/booking";
import { DEFAULT_LOCALE, isLocale } from "@cortame/i18n/locales";
import { localDate, longDate, timeLabel } from "../../components/booking/format";
import { describeItems } from "../appointments/items";
import { bookingPath } from "../booking/paths";
import { serverEnv } from "../env";
import { isTestModeFromProcess } from "../env/test-mode";
import { managePath } from "../manage/paths";
import { createSupabaseAdminClient } from "../supabase/admin";
import { sendEmail, type SendResult } from "./send";

/**
 * Correo al cliente cuando reserva, cambia o cancela su cita (RF-34), en el idioma en que
 * reservó y con el archivo .ics. Se llama después de responder (after() de Next.js), así
 * que un correo lento o caído nunca retrasa ni rompe la reserva.
 *
 * El token en claro solo existe en la petición que lo crea o que lo trae en el enlace:
 * por eso lo pasa quien llama y no se lee de la base de datos (allí solo está su hash).
 */
export async function sendAppointmentEmail(
  kind: BookingEmailKind,
  appointmentId: string,
  token: string | null,
  now: Temporal.Instant = Temporal.Now.instant(),
): Promise<SendResult> {
  const supabase = createSupabaseAdminClient();
  if (!supabase) return "skipped";
  let siteUrl: string;
  try {
    siteUrl = serverEnv().SITE_URL;
  } catch {
    return "skipped";
  }

  const { data } = await supabase
    .from("appointments")
    .select(
      "id, starts_at, ends_at, locale, sequence, contact_email, salons(slug, name, address, phone, time_zone), appointment_items(position, service_name, staff(name))",
    )
    .eq("id", appointmentId)
    .maybeSingle();
  // Solo el email que se escribió al hacer esta cita, nunca el de la ficha del cliente:
  // quien reserva con el móvil de otra persona no hace que le lleguen correos (ADR 0019).
  const to = data?.contact_email;
  const salon = data?.salons;
  const item = data ? [...data.appointment_items].sort((a, b) => a.position - b.position)[0] : null;
  if (!data || !to || !salon || !item) return "skipped";
  if (kind !== "cancelled" && !token) return "skipped";

  const described = describeItems(data.appointment_items);
  const locale = isLocale(data.locale) ? data.locale : DEFAULT_LOCALE;
  const start = Temporal.Instant.from(data.starts_at);
  const end = Temporal.Instant.from(data.ends_at);
  const actionUrl = new URL(
    kind === "cancelled" || !token ? bookingPath(locale, salon.slug) : managePath(locale, token),
    siteUrl,
  ).toString();

  const emailData = {
    kind,
    salonName: salon.name,
    serviceName: described.serviceName,
    staffName: described.staffName || null,
    dateLabel: longDate(localDate(start, salon.time_zone), locale),
    timeLabel: timeLabel(start, salon.time_zone),
    address: salon.address,
    phone: salon.phone,
    actionUrl,
  };
  const calendar = bookingCalendarTexts(locale, emailData);
  const method = kind === "cancelled" ? "CANCEL" : "PUBLISH";
  const ics = buildIcs({
    uid: `${data.id}@cortame`,
    sequence: data.sequence,
    method,
    start,
    end,
    stamp: now,
    summary: calendar.summary,
    location: salon.address,
    description: kind === "cancelled" ? null : calendar.description,
    url: kind === "cancelled" ? null : actionUrl,
  });

  const result = await sendEmail(
    { to, ...renderBookingEmail(locale, emailData, { testMode: isTestModeFromProcess() }) },
    {
      idempotencyKey: `cita-${data.id}-${kind}-${data.sequence}`,
      attachments: [
        { filename: "cita.ics", contentType: `text/calendar; method=${method}`, content: ics },
      ],
    },
  );
  // Solo el motivo: ni direcciones ni contenidos en los registros (RNF-41).
  if (result === "failed") console.error("appointment-email: delivery_failed");
  return result;
}
