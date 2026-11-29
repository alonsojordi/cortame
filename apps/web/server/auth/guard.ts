import "server-only";
import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { createSupabaseServerClient } from "../supabase/server";
import { MFA_PATHS, ownerMfaRequirement } from "./mfa";

/**
 * Para páginas del panel: exige sesión (si no, a /entrar) y, si la persona es owner con la
 * MFA activada, que la verifique (RNF-01). Si aún no la ha activado, entra igualmente y
 * `mfaSuggested` permite recordárselo (ADR 0007), salvo que ya no se pueda aplazar porque
 * su salón tiene citas fuera del modo prueba: entonces, a activarla (ADR 0010).
 * getClaims verifica la firma del JWT.
 */
export async function requirePanelSession() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const locale = await getLocale();
  if (!data?.claims) {
    return redirect({ href: "/entrar", locale });
  }
  const mfa = await ownerMfaRequirement(supabase, data.claims);
  if (mfa === "verify") {
    return redirect({ href: MFA_PATHS.verify, locale });
  }
  if (mfa === "enroll") {
    return redirect({ href: MFA_PATHS.enroll, locale });
  }
  const email = typeof data.claims.email === "string" ? data.claims.email : "";
  return { supabase, userId: data.claims.sub, email, locale, mfaSuggested: mfa === "suggest" };
}

export type PanelSession = Awaited<ReturnType<typeof requirePanelSession>>;
