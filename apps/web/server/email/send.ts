import "server-only";
import type { OutgoingEmail } from "@cortame/email";

export interface EmailAttachment {
  filename: string;
  contentType: string;
  content: string;
}

export type SendResult = "sent" | "skipped" | "failed";

interface SendConfig {
  resendKey?: string;
  from: string;
  mailpitUrl?: string;
}

function configFromEnv(): SendConfig {
  return {
    resendKey: process.env.RESEND_API_KEY || undefined,
    from: process.env.EMAIL_FROM || "Cortame <onboarding@resend.dev>",
    mailpitUrl: process.env.MAILPIT_URL || undefined,
  };
}

/**
 * Envía un correo transaccional (ADR 0004, RF-34).
 * - Con RESEND_API_KEY, por la API de Resend (https://resend.com/docs/api-reference/emails/send-email).
 * - En local y en la CI, con MAILPIT_URL, a Mailpit (https://mailpit.axllent.org/docs/api-v1/).
 * - Sin ninguna de las dos, no envía nada y devuelve "skipped": la reserva sigue adelante y
 *   el cliente tiene el enlace en la pantalla de confirmación.
 * Nunca lanza ni registra direcciones ni contenidos (RNF-41).
 */
export async function sendEmail(
  email: OutgoingEmail,
  options: { idempotencyKey: string; attachments?: EmailAttachment[] },
  config: SendConfig = configFromEnv(),
  fetcher: typeof fetch = fetch,
): Promise<SendResult> {
  const attachments = options.attachments ?? [];
  try {
    if (config.resendKey) {
      const res = await fetcher("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.resendKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": options.idempotencyKey,
        },
        body: JSON.stringify({
          from: config.from,
          to: [email.to],
          subject: email.subject,
          html: email.html,
          text: email.text,
          // Resend deduce el tipo por la extensión del nombre del archivo.
          attachments: attachments.map((a) => ({
            filename: a.filename,
            content: Buffer.from(a.content, "utf8").toString("base64"),
          })),
        }),
        signal: AbortSignal.timeout(10_000),
      });
      return res.ok ? "sent" : "failed";
    }
    if (config.mailpitUrl) {
      const res = await fetcher(`${config.mailpitUrl}/api/v1/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          From: { Email: "no-reply@cortame.test", Name: "Cortame" },
          To: [{ Email: email.to }],
          Subject: email.subject,
          HTML: email.html,
          Text: email.text,
          Attachments: attachments.map((a) => ({
            Filename: a.filename,
            ContentType: a.contentType,
            Content: Buffer.from(a.content, "utf8").toString("base64"),
          })),
        }),
        signal: AbortSignal.timeout(10_000),
      });
      return res.ok ? "sent" : "failed";
    }
    return "skipped";
  } catch {
    return "failed";
  }
}
