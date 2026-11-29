import { getDirection, LOCALE_META, type Locale } from "@cortame/i18n/locales";
import ar from "@cortame/i18n/messages/ar" with { type: "json" };
import ca from "@cortame/i18n/messages/ca" with { type: "json" };
import de from "@cortame/i18n/messages/de" with { type: "json" };
import en from "@cortame/i18n/messages/en" with { type: "json" };
import es from "@cortame/i18n/messages/es" with { type: "json" };
import { colors, minTarget } from "@cortame/tokens";
import { emailSubject, escapeHtml, type EmailOptions, type RenderedEmail } from "./render.ts";

type Messages = typeof es;
const MESSAGES: Record<Locale, Messages> = { es, ca, en, de, ar };

export type BookingEmailKind = "confirmed" | "changed" | "cancelled";

/** Datos ya formateados en el idioma y la zona del salón: aquí no se calcula ninguna fecha. */
export interface BookingEmailData {
  kind: BookingEmailKind;
  salonName: string;
  serviceName: string;
  staffName: string | null;
  dateLabel: string;
  timeLabel: string;
  address: string | null;
  phone: string | null;
  /** Enlace de gestión (confirmada o cambiada) o de la página de reserva (cancelada). */
  actionUrl: string;
}

/** Sustituye {clave} por su valor. Los textos del correo no usan ICU. */
export function fillTemplate(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match);
}

/** Una cabecera de correo nunca lleva saltos de línea, aunque el nombre del salón los traiga. */
function oneLine(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
}

/** Textos del archivo de calendario, en el idioma de la cita. */
export function bookingCalendarTexts(
  locale: Locale,
  data: Pick<BookingEmailData, "salonName" | "serviceName" | "actionUrl">,
): { summary: string; description: string } {
  const t = MESSAGES[locale].email.booking;
  return {
    summary: fillTemplate(t.calendarSummary, {
      service: data.serviceName,
      salon: data.salonName,
    }),
    description: fillTemplate(t.calendarDescription, { url: data.actionUrl }),
  };
}

/**
 * Correo de la cita (RF-34) en el idioma en que se reservó: confirmada, cambiada o
 * cancelada. Mismo estilo que el de acceso: tablas con estilos en línea y colores de
 * @cortame/tokens, sin imágenes ni recursos remotos (RGPD: nada rastrea la apertura).
 */
export function renderBookingEmail(
  locale: Locale,
  data: BookingEmailData,
  options: EmailOptions = {},
): RenderedEmail {
  const m = MESSAGES[locale];
  const t = m.email.booking;
  const kind = t[data.kind];
  const dir = getDirection(locale);
  const align = dir === "rtl" ? "right" : "left";
  const machine = LOCALE_META[locale].quality === "machine" ? m.language.machineNotice : null;
  const font = "Arial, Helvetica, sans-serif";
  const values = { salon: data.salonName, date: data.dateLabel, time: data.timeLabel };
  const subject = emailSubject(locale, oneLine(fillTemplate(kind.subject, values)), options);
  const when = fillTemplate(t.when, values);
  const withStaff = data.staffName ? fillTemplate(t.with, { staff: data.staffName }) : null;
  const button = data.kind === "cancelled" ? t.bookAgain : t.manageButton;
  const href = escapeHtml(data.actionUrl);
  const footer = fillTemplate(t.footer, { salon: data.salonName });

  const row = (content: string, style = "font-size:16px;line-height:24px;padding-bottom:8px;") =>
    `<tr><td style="${style}">${content}</td></tr>`;

  const html = `<!doctype html>
<html lang="${locale}" dir="${dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:${colors.toalla};color:${colors.acero};font-family:${font};">
<div style="display:none;max-height:0;overflow:hidden;">${escapeHtml(when)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${colors.toalla};">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:480px;text-align:${align};">
${row(escapeHtml(data.salonName), "font-size:20px;line-height:28px;font-weight:bold;padding-bottom:16px;")}
${machine ? row(escapeHtml(machine), "font-size:14px;line-height:20px;padding-bottom:16px;") : ""}
${row(escapeHtml(kind.title), "font-size:24px;line-height:32px;font-weight:bold;padding-bottom:16px;")}
${row(`<strong>${escapeHtml(data.serviceName)}</strong>`)}
${row(escapeHtml(when))}
${withStaff ? row(escapeHtml(withStaff)) : ""}
${data.address ? row(escapeHtml(data.address)) : ""}
${data.phone ? row(`<a href="tel:${escapeHtml(data.phone)}" dir="ltr" style="color:${colors.desinfectanteTexto};">${escapeHtml(data.phone)}</a>`) : ""}
${row(escapeHtml(kind.body), "font-size:16px;line-height:24px;padding-top:16px;padding-bottom:24px;")}
<tr><td style="padding-bottom:24px;"><a href="${href}" style="display:inline-block;min-height:${minTarget};box-sizing:border-box;background-color:${colors.desinfectanteTexto};color:${colors.blanco};font-size:16px;line-height:24px;font-weight:bold;text-decoration:none;padding:10px 24px;border-radius:4px;">${escapeHtml(button)}</a></td></tr>
${row(escapeHtml(t.fallback), "font-size:14px;line-height:20px;padding-bottom:8px;")}
<tr><td dir="ltr" style="font-size:14px;line-height:20px;padding-bottom:24px;word-break:break-all;"><a href="${href}" style="color:${colors.desinfectanteTexto};">${href}</a></td></tr>
${row(escapeHtml(footer), "font-size:14px;line-height:20px;")}
</table>
</td></tr>
</table>
</body>
</html>`;

  const text = [
    data.salonName,
    "",
    ...(machine ? [machine, ""] : []),
    kind.title,
    "",
    data.serviceName,
    when,
    ...(withStaff ? [withStaff] : []),
    ...(data.address ? [data.address] : []),
    ...(data.phone ? [data.phone] : []),
    "",
    kind.body,
    "",
    `${button}: ${data.actionUrl}`,
    "",
    footer,
    "",
  ].join("\n");

  return { subject, html, text };
}
