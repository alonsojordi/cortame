"use server";

import { magicLinkRequestSchema, rememberDeviceSchema } from "@cortame/core";
import { createClient } from "@supabase/supabase-js";
import { isLocale } from "@cortame/i18n";
import { getLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { serverEnv } from "../env";
import { createSupabaseServerClient } from "../supabase/server";
import { setRememberCookie } from "./remember";
import { testLoginConfigFromProcess } from "./test-login-config";

export type MagicLinkState = { status: "idle" | "sent" | "invalid" | "error" };

/**
 * Solicita un enlace mágico (RF-01, RNF-02).
 * - Valida en servidor con el esquema de @cortame/core (RNF-20).
 * - La respuesta no depende de si el email existe: sin enumeración de cuentas.
 * - No registra el email en ningún log (RNF-41).
 * - El límite de envíos lo aplica Supabase Auth (supabase/config.jsonc, auth.rate_limit y auth.email.max_frequency).
 */
export async function requestMagicLink(
  _prev: MagicLinkState,
  formData: FormData,
): Promise<MagicLinkState> {
  const parsed = magicLinkRequestSchema.safeParse({
    email: formData.get("email"),
    locale: await getLocale(),
  });
  if (!parsed.success) return { status: "invalid" };

  // El idioma viaja en redirect_to: lo usa el Send Email Hook para el correo y /auth/confirm
  // para volver a la web en ese idioma (RF-52). Supabase conserva la query al validar la URL.
  const redirectTo = new URL("/auth/confirm", serverEnv().SITE_URL);
  if (isLocale(parsed.data.locale)) redirectTo.searchParams.set("locale", parsed.data.locale);

  // «Recordarme en este dispositivo» (ADR 0018): la elección se queda en este navegador, no
  // en el enlace, para que solo cuente si el enlace se abre aquí.
  const remember = rememberDeviceSchema.safeParse(formData.get("remember")).success;
  await setRememberCookie(remember ? "pedido" : null);

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data.email,
    options: {
      shouldCreateUser: true,
      emailRedirectTo: redirectTo.toString(),
      data: isLocale(parsed.data.locale) ? { locale: parsed.data.locale } : undefined,
    },
  });

  // Solo los fallos de servicio (p. ej. límite de envíos) muestran un error genérico.
  if (error && (error.status === undefined || error.status >= 429)) {
    return { status: "error" };
  }
  return { status: "sent" };
}

export async function signOut(): Promise<never> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  // Al salir se retira también el consentimiento de «Recordarme».
  await setRememberCookie(null);
  const locale = await getLocale();
  redirect(locale === "es" ? "/entrar" : `/${locale}/entrar`);
}

/**
 * Entrar con la cuenta de prueba sin correo (ADR 0005). Solo en previews y local: la
 * configuración se vuelve a comprobar aquí, en servidor, aunque el botón no se muestre.
 * La clave secreta solo se usa en este servidor y nunca llega al navegador.
 */
export async function signInAsTestUser(): Promise<never> {
  const locale = await getLocale();
  const panel = locale === "es" ? "/panel" : `/${locale}/panel`;
  const login = locale === "es" ? "/entrar" : `/${locale}/entrar`;

  const config = testLoginConfigFromProcess();
  if (!config) redirect(login);

  const admin = createClient(serverEnv().NEXT_PUBLIC_SUPABASE_URL, config.secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  // Crea la cuenta la primera vez; si ya existe, Supabase responde con un error que se ignora.
  await admin.auth.admin.createUser({ email: config.email, email_confirm: true });
  const { data, error } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email: config.email,
  });
  if (error || !data.properties.hashed_token) redirect(`${login}?error=enlace`);

  await setRememberCookie(null);
  const supabase = await createSupabaseServerClient({ remember: false });
  const { error: verifyError } = await supabase.auth.verifyOtp({
    token_hash: data.properties.hashed_token,
    type: "email",
  });
  redirect(verifyError ? `${login}?error=enlace` : panel);
}
