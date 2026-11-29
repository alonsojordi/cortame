"use server";

import { totpCodeSchema } from "@cortame/core";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { redirect } from "@/i18n/navigation";
import { demoRoleOf } from "../demo/queries";
import { createSupabaseServerClient } from "../supabase/server";

export type EnrollState =
  | { status: "idle" | "error" | "demo" }
  | { status: "ready"; factorId: string; qrCode: string; secret: string };

export type VerifyState = { status: "idle" | "invalid" };

async function requireUser() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) {
    redirect({ href: "/entrar", locale: await getLocale() });
  }
  return supabase;
}

/**
 * Paso 1 del alta de MFA (RNF-01): crea un factor TOTP sin verificar y devuelve el QR y la
 * clave para la app de autenticación. Antes borra los intentos sin verificar, para que no se
 * acumulen (Supabase limita los factores por usuario, auth.mfa.max_enrolled_factors).
 * Se hace con un botón y no al cargar la página: un GET no debe crear nada.
 */
export async function startTotpEnrollment(): Promise<EnrollState> {
  const supabase = await requireUser();
  // En una cuenta demo compartida, activar la MFA dejaría fuera a todos los demás (ADR 0012).
  if (await demoRoleOf(supabase)) return { status: "demo" };
  const { data: factors } = await supabase.auth.mfa.listFactors();
  for (const factor of factors?.all ?? []) {
    if (factor.factor_type === "totp" && factor.status === "unverified") {
      await supabase.auth.mfa.unenroll({ factorId: factor.id });
    }
  }

  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: "Cortame",
    issuer: "Cortame",
  });
  if (error || !data) return { status: "error" };
  return {
    status: "ready",
    factorId: data.id,
    qrCode: data.totp.qr_code,
    secret: data.totp.secret,
  };
}

const enrollVerifySchema = z.object({ factorId: z.uuid(), code: totpCodeSchema });

/** Paso 2: comprueba el primer código. Al verificarse, la sesión pasa a aal2. */
export async function confirmTotpEnrollment(
  _prev: VerifyState,
  formData: FormData,
): Promise<VerifyState> {
  const parsed = enrollVerifySchema.safeParse({
    factorId: formData.get("factorId"),
    code: formData.get("code") ?? "",
  });
  if (!parsed.success) return { status: "invalid" };

  const supabase = await requireUser();
  const { error } = await supabase.auth.mfa.challengeAndVerify(parsed.data);
  if (error) return { status: "invalid" };

  redirect({ href: "/panel", locale: await getLocale() });
  return { status: "idle" };
}

/** Inicio de sesión de un owner con MFA: pasa la sesión de aal1 a aal2. */
export async function verifyTotp(_prev: VerifyState, formData: FormData): Promise<VerifyState> {
  const code = totpCodeSchema.safeParse(formData.get("code") ?? "");
  if (!code.success) return { status: "invalid" };

  const supabase = await requireUser();
  const { data: factors } = await supabase.auth.mfa.listFactors();
  const factor = factors?.totp[0];
  if (!factor) {
    redirect({ href: "/panel/seguridad/activar", locale: await getLocale() });
    return { status: "idle" };
  }

  const { error } = await supabase.auth.mfa.challengeAndVerify({
    factorId: factor.id,
    code: code.data,
  });
  if (error) return { status: "invalid" };

  redirect({ href: "/panel", locale: await getLocale() });
  return { status: "idle" };
}
