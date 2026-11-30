import { getDirection, LOCALE_META, type Locale } from "@cortame/i18n/locales";
import ar from "@cortame/i18n/messages/ar" with { type: "json" };
import ca from "@cortame/i18n/messages/ca" with { type: "json" };
import de from "@cortame/i18n/messages/de" with { type: "json" };
import en from "@cortame/i18n/messages/en" with { type: "json" };
import es from "@cortame/i18n/messages/es" with { type: "json" };
import { colors, minTarget } from "@cortame/tokens";

type Messages = typeof es;

const MESSAGES: Record<Locale, Messages> = { es, ca, en, de, ar };

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

export interface EmailOptions {
  /** Modo prueba (ADR 0010): el asunto empieza por "[Prueba]" en el idioma del correo. */
  testMode?: boolean;
}

/** Asunto del correo, con el prefijo de prueba si hace falta. */
export function emailSubject(locale: Locale, subject: string, options: EmailOptions = {}): string {
  return options.testMode ? `${MESSAGES[locale].email.testPrefix} ${subject}` : subject;
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Correo del enlace mágico, o del enlace para crear una contraseña nueva (ADR 0015), en el
 * idioma de la persona (RF-01, RF-52).
 * HTML de tablas con estilos en línea, como exigen los clientes de correo; colores de @cortame/tokens.
 * Sin imágenes ni recursos remotos: nada que rastree la apertura (RGPD).
 */
export function renderLoginEmail(
  locale: Locale,
  link: string,
  options: EmailOptions = {},
  kind: "login" | "recovery" = "login",
): RenderedEmail {
  const m = MESSAGES[locale];
  const t = m.email[kind];
  const subject = emailSubject(locale, t.subject, options);
  const dir = getDirection(locale);
  const align = dir === "rtl" ? "right" : "left";
  const machine = LOCALE_META[locale].quality === "machine" ? m.language.machineNotice : null;
  const href = escapeHtml(link);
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
<div style="display:none;max-height:0;overflow:hidden;">${escapeHtml(t.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${colors.toalla};">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:480px;text-align:${align};">
<tr><td style="font-size:20px;line-height:28px;font-weight:bold;padding-bottom:16px;">${escapeHtml(m.common.appName)}</td></tr>
${machine ? `<tr><td style="font-size:14px;line-height:20px;padding-bottom:16px;">${escapeHtml(machine)}</td></tr>` : ""}
<tr><td style="font-size:16px;line-height:24px;padding-bottom:24px;">${escapeHtml(t.body)}</td></tr>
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
    t.body,
    "",
    `${t.button}: ${link}`,
    "",
    t.ignore,
    "",
  ].join("\n");

  return { subject, html, text };
}
