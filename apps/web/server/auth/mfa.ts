import "server-only";
import { isPlatformAdminFromProcess } from "../admin/config";
import type { createSupabaseServerClient } from "../supabase/server";

type SupabaseServerClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

export type MfaRequirement = "none" | "suggest" | "verify";

/**
 * MFA TOTP de propietarios (RNF-01, ADR 0007) y de la administración de la plataforma
 * (ADR 0006).
 * - "suggest": es owner o administrador y aún no ha activado la MFA. Un owner puede
 *   aplazarla y el panel se lo recuerda. La administración no se abre sin ella.
 * - "verify": tiene un factor activado, pero esta sesión solo ha pasado el enlace mágico (aal1).
 *   Es obligatorio verificarlo.
 * - "none": no es owner ni administrador, o ya está en aal2.
 * La base de datos aplica la misma regla (app.owner_mfa_ok): con un factor activado,
 * las escrituras de owner exigen aal2.
 */
export async function ownerMfaRequirement(
  supabase: SupabaseServerClient,
  claims: { sub: string; email?: unknown },
): Promise<MfaRequirement> {
  if (!isPlatformAdminFromProcess(claims.email)) {
    const { data: owned } = await supabase
      .from("memberships")
      .select("id")
      .eq("user_id", claims.sub)
      .eq("role", "owner")
      .limit(1);
    if (!owned || owned.length === 0) return "none";
  }

  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel === "aal2") return "none";
  return aal?.nextLevel === "aal2" ? "verify" : "suggest";
}

export const MFA_PATHS = {
  enroll: "/panel/seguridad/activar",
  verify: "/panel/seguridad/verificar",
} as const;
