import "server-only";
import { getLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { redirect } from "@/i18n/navigation";
import { MFA_PATHS, ownerMfaRequirement } from "../auth/mfa";
import { demoRoleOf } from "../demo/queries";
import { createSupabaseServerClient } from "../supabase/server";
import { isPlatformAdminFromProcess } from "./config";

/**
 * Para las páginas de administración (ADR 0006): exige sesión, que el correo verificado
 * esté en PLATFORM_ADMIN_EMAILS y la verificación en dos pasos (aal2). Aquí la MFA no se
 * puede aplazar (ADR 0007). A quien no es administrador se le responde 404, sin revelar
 * que la página existe.
 *
 * Administrador demo (ADR 0012): con el modo prueba encendido en la web y en la base de datos,
 * la cuenta demo de administración entra sin MFA (es compartida: nadie podría tener su
 * segundo factor). A cambio, solo ve los salones demo, sin cuentas ni datos reales.
 */
export type PlatformAdmin = { email: string; demo: boolean };

export async function requirePlatformAdmin(): Promise<PlatformAdmin> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const locale = await getLocale();
  if (!data?.claims) return redirect({ href: "/entrar", locale });
  if (!isPlatformAdminFromProcess(data.claims.email)) {
    if ((await demoRoleOf(supabase)) === "admin") {
      return { email: String(data.claims.email), demo: true };
    }
    notFound();
  }

  const mfa = await ownerMfaRequirement(supabase, data.claims);
  if (mfa === "suggest" || mfa === "enroll") return redirect({ href: MFA_PATHS.enroll, locale });
  if (mfa === "verify") return redirect({ href: MFA_PATHS.verify, locale });
  return { email: String(data.claims.email), demo: false };
}
