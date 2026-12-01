"use server";

import {
  emailSchema,
  passwordSchema,
  passwordSignInSchema,
  passwordSignUpSchema,
  rememberDeviceSchema,
} from "@cortame/core";
import { isLocale } from "@cortame/i18n";
import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { serverEnv } from "../env";
import { isTestModeFromProcess } from "../env/test-mode";
import { TEST_USER_EMAIL, TEST_USER_NAME } from "./test-user";
import { createSupabaseServerClient } from "../supabase/server";
import { setRememberCookie } from "./remember";

/**
 * Acceso con email y contraseña para peluquerías (ADR 0015). Supabase Auth guarda la
 * contraseña con bcrypt y aplica el mínimo de fuerza (supabase/config.jsonc); aquí se repite
 * la validación con los esquemas de @cortame/core (RNF-20). Nada de lo escrito va a los logs
 * (RNF-41) ni vuelve a la página: la contraseña nunca se devuelve en el estado.
 */

export type PasswordFormState = {
  status:
    | "idle"
    | "sent"
    | "saved"
    | "invalidEmail"
    | "weak"
    | "wrong"
    | "notConfirmed"
    | "same"
    | "error";
  email?: string;
};

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

/** /auth/confirm con el idioma de la persona y, si hace falta, a dónde ir después. */
async function confirmUrl(next?: "contrasena"): Promise<string> {
  const url = new URL("/auth/confirm", serverEnv().SITE_URL);
  const locale = await getLocale();
  if (isLocale(locale)) url.searchParams.set("locale", locale);
  if (next) url.searchParams.set("next", next);
  return url.toString();
}

export async function signInWithPassword(
  _prev: PasswordFormState,
  formData: FormData,
): Promise<PasswordFormState> {
  // En la web de prueba, el usuario "test" es la cuenta de prueba (ADR 0017).
  const typed = text(formData, "email");
  const email =
    isTestModeFromProcess() && typed.trim().toLowerCase() === TEST_USER_NAME
      ? TEST_USER_EMAIL
      : typed;
  const parsed = passwordSignInSchema.safeParse({ email, password: text(formData, "password") });
  if (!parsed.success) return { status: "wrong", email };

  // «Recordarme en este dispositivo» (ADR 0018): solo con la casilla marcada la sesión dura
  // más que el navegador.
  const remember = rememberDeviceSchema.safeParse(formData.get("remember")).success;
  const supabase = await createSupabaseServerClient({ remember });
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    if (error.code === "email_not_confirmed") return { status: "notConfirmed", email };
    // Mismo mensaje si el email no existe o la contraseña falla: sin enumeración de cuentas.
    if (error.code === "invalid_credentials") return { status: "wrong", email };
    return { status: "error", email };
  }
  await setRememberCookie(remember ? "recordar" : null);
  // El panel decide lo demás (MFA del owner incluida, RNF-01).
  return redirect({ href: "/panel", locale: await getLocale() });
}

export async function signUpWithPassword(
  _prev: PasswordFormState,
  formData: FormData,
): Promise<PasswordFormState> {
  const email = text(formData, "email");
  if (!emailSchema.safeParse(email).success) return { status: "invalidEmail", email };
  const parsed = passwordSignUpSchema.safeParse({ email, password: text(formData, "password") });
  if (!parsed.success) return { status: "weak", email };

  const locale = await getLocale();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: await confirmUrl(),
      data: isLocale(locale) ? { locale } : undefined,
    },
  });
  if (error) {
    if (error.code === "weak_password") return { status: "weak", email };
    // Si el email ya tiene cuenta, Supabase responde igual que si fuera nueva (sin
    // enumeración); solo los fallos de servicio llegan aquí.
    return { status: "error", email };
  }
  return { status: "sent" };
}

export async function requestPasswordReset(
  _prev: PasswordFormState,
  formData: FormData,
): Promise<PasswordFormState> {
  const email = text(formData, "email");
  const parsed = emailSchema.safeParse(email);
  if (!parsed.success) return { status: "invalidEmail", email };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data, {
    redirectTo: await confirmUrl("contrasena"),
  });
  // La respuesta no depende de si el email existe; solo los fallos de servicio cambian.
  if (error && (error.status === undefined || error.status >= 429)) {
    return { status: "error", email };
  }
  return { status: "sent" };
}

/** Guarda una contraseña nueva para la cuenta con sesión (tras el enlace del correo). */
export async function updatePassword(
  _prev: PasswordFormState,
  formData: FormData,
): Promise<PasswordFormState> {
  const parsed = passwordSchema.safeParse(text(formData, "password"));
  if (!parsed.success) return { status: "weak" };

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return redirect({ href: "/entrar", locale: await getLocale() });

  const { error } = await supabase.auth.updateUser({ password: parsed.data });
  if (error) {
    if (error.code === "same_password") return { status: "same" };
    if (error.code === "weak_password") return { status: "weak" };
    return { status: "error" };
  }
  return { status: "saved" };
}
