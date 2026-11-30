import { getDirection, LOCALE_META, type Locale } from "@cortame/i18n/locales";
import ar from "@cortame/i18n/messages/ar" with { type: "json" };
import ca from "@cortame/i18n/messages/ca" with { type: "json" };
import de from "@cortame/i18n/messages/de" with { type: "json" };
import en from "@cortame/i18n/messages/en" with { type: "json" };
import es from "@cortame/i18n/messages/es" with { type: "json" };
import { colors, minTarget } from "@cortame/tokens";
import { fillTemplate } from "./booking.ts";
import { emailSubject, escapeHtml, type EmailOptions, type RenderedEmail } from "./render.ts";

type Messages = typeof es;
const MESSAGES: Record<Locale, Messages> = { es, ca, en, de, ar };

export interface StaffInviteData {
  salonName: string;
  staffName: string;
  /** El email invitado: con él tiene que entrar en Cortame. */
  email: string;
  /** Página para entrar en Cortame, en el idioma del correo. */
  loginUrl: string;
}

/** Una cabecera de correo nunca lleva saltos de línea, aunque el nombre del salón los traiga. */
function oneLine(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
}

/**
 * Invitación a un profesional para que entre con su cuenta (RF-06, ADR 0016), en el idioma
 * del salón. No lleva token: se acepta desde el panel, entrando con el email invitado.
 * HTML de tablas con estilos en línea y sin recursos remotos (RGPD), como los demás correos.
 */
export function renderStaffInviteEmail(
  locale: Locale,
  data: StaffInviteData,
  options: EmailOptions = {},
): RenderedEmail {
  const m = MESSAGES[locale];
  const t = m.email.staffInvite;
  const values = {
    salon: oneLine(data.salonName),
    staff: oneLine(data.staffName),
    email: data.email,
  };
  const subject = emailSubject(locale, fillTemplate(t.subject, values), options);
  const body = fillTemplate(t.body, values);
  const how = fillTemplate(t.how, values);
  const dir = getDirection(locale);
  const align = dir === "rtl" ? "right" : "left";
  const machine = LOCALE_META[locale].quality === "machine" ? m.language.machineNotice : null;
  const href = escapeHtml(data.loginUrl);
  const font = "Arial, Helvetica, sans-serif";

  const html = `<!doctype html>
<html lang="${locale}" dir="${dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:${colors.toalla};color:${colors.acero};font-family:${font};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${colors.toalla};">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:480px;text-align:${align};">
<tr><td style="font-size:20px;line-height:28px;font-weight:bold;padding-bottom:16px;">${escapeHtml(m.common.appName)}</td></tr>
${machine ? `<tr><td style="font-size:14px;line-height:20px;padding-bottom:16px;">${escapeHtml(machine)}</td></tr>` : ""}
<tr><td style="font-size:16px;line-height:24px;padding-bottom:16px;">${escapeHtml(body)}</td></tr>
<tr><td style="font-size:16px;line-height:24px;padding-bottom:24px;">${escapeHtml(how)}</td></tr>
<tr><td style="padding-bottom:24px;"><a href="${href}" style="display:inline-block;min-height:${minTarget};box-sizing:border-box;background-color:${colors.desinfectanteTexto};color:${colors.blanco};font-size:16px;line-height:24px;font-weight:bold;text-decoration:none;padding:10px 24px;border-radius:4px;">${escapeHtml(t.button)}</a></td></tr>
<tr><td style="font-size:14px;line-height:20px;padding-bottom:8px;">${escapeHtml(t.fallback)}</td></tr>
<tr><td dir="ltr" style="font-size:14px;line-height:20px;padding-bottom:24px;word-break:break-all;"><a href="${href}" style="color:${colors.desinfectanteTexto};">${href}</a></td></tr>
<tr><td style="font-size:14px;line-height:20px;">${escapeHtml(t.ignore)}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

  const text = [
    m.common.appName,
    "",
    ...(machine ? [machine, ""] : []),
    body,
    "",
    how,
    "",
    `${t.button}: ${data.loginUrl}`,
    "",
    t.ignore,
    "",
  ].join("\n");

  return { subject, html, text };
}
