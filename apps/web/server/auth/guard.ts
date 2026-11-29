import "server-only";
import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { createSupabaseServerClient } from "../supabase/server";
import { MFA_PATHS, ownerMfaRequirement } from "./mfa";

/**
 * Para páginas del panel: exige sesión (si no, a /entrar) y, si la persona es owner,
 * la verificación en dos pasos (RNF-01). getClaims verifica la firma del JWT en servidor.
 */
export async function requirePanelSession() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const locale = await getLocale();
  if (!data?.claims) {
    return redirect({ href: "/entrar", locale });
  }
  const mfa = await ownerMfaRequirement(supabase, data.claims.sub);
  if (mfa !== "none") {
    return redirect({ href: MFA_PATHS[mfa], locale });
  }
  const email = typeof data.claims.email === "string" ? data.claims.email : "";
  return { supabase, userId: data.claims.sub, email, locale };
}

export type PanelSession = Awaited<ReturnType<typeof requirePanelSession>>;
