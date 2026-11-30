import { DEFAULT_LOCALE, isLocale, type Locale } from "@cortame/i18n/locales";

/**
 * Carga que envía Supabase Auth al Send Email Hook (solo los campos que usamos).
 * Documentación oficial: https://supabase.com/docs/guides/auth/auth-hooks/send-email-hook
 * Se valida a mano, sin zod, para que la función de Supabase no dependa de npm al arrancar.
 */
export interface SendEmailHookPayload {
  user: { email: string; user_metadata?: Record<string, unknown> };
  email_data: {
    token_hash: string;
    redirect_to: string;
    email_action_type: string;
    site_url: string;
  };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function boundedString(value: unknown, min: number, max: number): value is string {
  return typeof value === "string" && value.length >= min && value.length <= max;
}

export function parseSendEmailHookPayload(value: unknown): SendEmailHookPayload | null {
  if (!isRecord(value) || !isRecord(value["user"]) || !isRecord(value["email_data"])) return null;
  const user = value["user"];
  const data = value["email_data"];
  const email = user["email"];
  const metadata = user["user_metadata"];
  if (!boundedString(email, 3, 320) || !EMAIL.test(email)) return null;
  if (metadata !== undefined && metadata !== null && !isRecord(metadata)) return null;
  if (
    !boundedString(data["token_hash"], 10, 512) ||
    !boundedString(data["redirect_to"], 0, 2048) ||
    !boundedString(data["email_action_type"], 1, 64) ||
    !boundedString(data["site_url"], 0, 2048)
  ) {
    return null;
  }
  return {
    user: { email, ...(isRecord(metadata) ? { user_metadata: metadata } : {}) },
    email_data: {
      token_hash: data["token_hash"],
      redirect_to: data["redirect_to"],
      email_action_type: data["email_action_type"],
      site_url: data["site_url"],
    },
  };
}

/** Tipos de envío que generan un enlace de acceso con nuestro flujo de enlace mágico (RF-01). */
const LOGIN_ACTIONS = new Set(["magiclink", "signup", "email"]);

export function isLoginAction(action: string): boolean {
  return LOGIN_ACTIONS.has(action);
}

/** Correo para crear una contraseña nueva (ADR 0014). */
export function isRecoveryAction(action: string): boolean {
  return action === "recovery";
}

function parseHttpUrl(value: string): URL | null {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

/**
 * Idioma del correo: el que la persona tenía elegido en la web al pedir el enlace
 * (parámetro `locale` de redirect_to); si no, el guardado al crear la cuenta; si no, es.
 */
export function pickEmailLocale(payload: SendEmailHookPayload): Locale {
  const fromRedirect = parseHttpUrl(payload.email_data.redirect_to)?.searchParams.get("locale");
  if (fromRedirect && isLocale(fromRedirect)) return fromRedirect;
  const fromMetadata = payload.user.user_metadata?.["locale"];
  if (typeof fromMetadata === "string" && isLocale(fromMetadata)) return fromMetadata;
  return DEFAULT_LOCALE;
}

/**
 * Enlace del correo: apunta a /auth/confirm de la propia app con token_hash y type (email, o
 * recovery para crear una contraseña nueva), que la ruta canjea con verifyOtp (flujo de
 * servidor recomendado por Supabase para SSR).
 * Si redirect_to falta o no es http(s), se usa site_url + /auth/confirm.
 */
export function buildLoginLink(
  payload: SendEmailHookPayload,
  type: "email" | "recovery" = "email",
): string | null {
  const base =
    parseHttpUrl(payload.email_data.redirect_to) ??
    (() => {
      const site = parseHttpUrl(payload.email_data.site_url);
      return site ? new URL("/auth/confirm", site) : null;
    })();
  if (!base) return null;
  base.searchParams.set("token_hash", payload.email_data.token_hash);
  base.searchParams.set("type", type);
  return base.toString();
}
