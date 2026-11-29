import "server-only";
import { isPlatformAdminFromProcess } from "../admin/config";
import type { createSupabaseServerClient } from "../supabase/server";

type SupabaseServerClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

export type MfaRequirement = "none" | "enroll" | "verify";

/**
 * MFA TOTP obligatoria para propietarios (RNF-01) y para la administración de la
 * plataforma (ADR 0006).
 * - "enroll": es owner o administrador y aún no tiene un factor TOTP verificado.
 * - "verify": tiene factor, pero esta sesión solo ha pasado el enlace mágico (aal1).
 * - "none": no es owner ni administrador, o ya está en aal2.
 * La base de datos lo garantiza también: las escrituras de owner exigen aal2.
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
  return aal?.nextLevel === "aal2" ? "verify" : "enroll";
}

export const MFA_PATHS = {
  enroll: "/panel/seguridad/activar",
  verify: "/panel/seguridad/verificar",
} as const;
