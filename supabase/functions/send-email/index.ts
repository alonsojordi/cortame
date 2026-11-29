// Send Email Hook de Supabase Auth (RF-01, RF-52): envía el enlace de acceso en el idioma
// que la persona eligió en la web. Documentación oficial:
// https://supabase.com/docs/guides/auth/auth-hooks/send-email-hook
//
// - La firma se comprueba con Standard Webhooks, como indica Supabase (Web Crypto, sin npm).
// - El contenido del correo sale de @cortame/email (lógica pura con tests en Vitest).
// - Con RESEND_API_KEY envía con Resend; en local y en la CI, con MAILPIT_URL, a Mailpit.
// - No registra emails ni enlaces: solo códigos de motivo (RNF-41).
import { buildAuthEmail, verifyWebhook, type OutgoingEmail } from "@cortame/email";

const hookSecret = Deno.env.get("SEND_EMAIL_HOOK_SECRET") ?? "";
const resendKey = Deno.env.get("RESEND_API_KEY");
const mailpitUrl = Deno.env.get("MAILPIT_URL");
const from = Deno.env.get("EMAIL_FROM") ?? "Cortame <onboarding@resend.dev>";
// Modo prueba del entorno (ADR 0010): solo con exactamente "true". El workflow de staging lo
// guarda como secreto de la función; producción no lo tendrá.
const testMode = Deno.env.get("CORTAME_TEST_MODE") === "true";

function failure(httpCode: number, message: string): Response {
  console.error(`send-email: ${message}`);
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  // Supabase reintenta los 503 solo si llevan retry-after.
  if (httpCode === 503) headers["retry-after"] = "2";
  return new Response(JSON.stringify({ error: { http_code: httpCode, message } }), {
    status: httpCode,
    headers,
  });
}

async function deliver(email: OutgoingEmail, idempotencyKey: string): Promise<boolean> {
  if (resendKey) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify({
        from,
        to: [email.to],
        subject: email.subject,
        html: email.html,
        text: email.text,
      }),
    });
    return res.ok;
  }
  if (mailpitUrl) {
    const res = await fetch(`${mailpitUrl}/api/v1/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        From: { Email: "no-reply@cortame.test", Name: "Cortame" },
        To: [{ Email: email.to }],
        Subject: email.subject,
        HTML: email.html,
        Text: email.text,
      }),
    });
    return res.ok;
  }
  return false;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return failure(405, "method_not_allowed");
  if (!hookSecret) return failure(500, "missing_hook_secret");

  const body = await req.text();
  const headers = {
    "webhook-id": req.headers.get("webhook-id"),
    "webhook-timestamp": req.headers.get("webhook-timestamp"),
    "webhook-signature": req.headers.get("webhook-signature"),
  };
  const payload = await verifyWebhook(hookSecret, headers, body);
  if (payload === null) return failure(401, "invalid_signature");

  const result = buildAuthEmail(payload, { testMode });
  if (!result.ok) return failure(400, result.reason);

  const sent = await deliver(result.email, headers["webhook-id"] ?? crypto.randomUUID());
  if (!sent) return failure(503, "delivery_failed");

  return new Response("{}", { status: 200, headers: { "Content-Type": "application/json" } });
});
