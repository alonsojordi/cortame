import {
  buildLoginLink,
  isLoginAction,
  isRecoveryAction,
  pickEmailLocale,
  parseSendEmailHookPayload,
} from "./auth-hook.ts";
import { renderLoginEmail, type EmailOptions, type RenderedEmail } from "./render.ts";

export * from "./auth-hook.ts";
export * from "./render.ts";
export * from "./webhook.ts";

export interface OutgoingEmail extends RenderedEmail {
  to: string;
}

export type BuildResult =
  | { ok: true; email: OutgoingEmail }
  | { ok: false; reason: "invalid_payload" | "unsupported_action" | "invalid_link" };

/**
 * Convierte la carga del Send Email Hook en el correo que hay que enviar.
 * Es lógica pura: la firma se comprueba antes y el envío lo hace quien llama.
 */
export function buildAuthEmail(payload: unknown, options: EmailOptions = {}): BuildResult {
  const parsed = parseSendEmailHookPayload(payload);
  if (!parsed) return { ok: false, reason: "invalid_payload" };
  const action = parsed.email_data.email_action_type;
  const kind = isLoginAction(action) ? "login" : isRecoveryAction(action) ? "recovery" : null;
  if (!kind) return { ok: false, reason: "unsupported_action" };
  const link = buildLoginLink(parsed, kind === "recovery" ? "recovery" : "email");
  if (!link) return { ok: false, reason: "invalid_link" };
  const locale = pickEmailLocale(parsed);
  return {
    ok: true,
    email: { to: parsed.user.email, ...renderLoginEmail(locale, link, options, kind) },
  };
}
