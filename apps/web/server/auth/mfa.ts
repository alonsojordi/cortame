import "server-only";
import { isPlatformAdminFromProcess } from "../admin/config";
import { demoRoleOf } from "../demo/queries";
import { isTestModeFromProcess } from "../env/test-mode";
import type { createSupabaseServerClient } from "../supabase/server";
import { decideMfaRequirement, type MfaRequirement } from "./mfa-policy";

type SupabaseServerClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

export type { MfaRequirement } from "./mfa-policy";

/**
 * MFA TOTP de propietarios (RNF-01, ADR 0007 y 0010) y de la administración de la
 * plataforma (ADR 0006). La regla está en mfa-policy.ts. La administración no se abre sin
 * MFA, aunque se pueda aplazar en el panel.
 * La base de datos aplica la misma regla (app.owner_mfa_ok).
 */
export async function ownerMfaRequirement(
  supabase: SupabaseServerClient,
  claims: { sub: string; email?: unknown },
): Promise<MfaRequirement> {
  let needsMfa = isPlatformAdminFromProcess(claims.email);
  if (!needsMfa) {
    const { data: owned } = await supabase
      .from("memberships")
      .select("id")
      .eq("user_id", claims.sub)
      .eq("role", "owner")
      .limit(1);
    needsMfa = Boolean(owned && owned.length > 0);
  }
  if (!needsMfa) return "none";
  // Cuentas demo compartidas (ADR 0012): nadie tendría su segundo factor, así que nunca se
  // exige. Se propone igual que a una cuenta real, para que la demo muestre el flujo completo,
  // pero la activación se queda en un aviso (mfa-actions.ts). La base de datos lo permite
  // porque están en modo prueba y sin factor.
  if (await demoRoleOf(supabase)) return "suggest";

  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  return decideMfaRequirement({
    needsMfa,
    currentLevel: aal?.currentLevel,
    nextLevel: aal?.nextLevel,
    webTestMode: isTestModeFromProcess(),
    deferral: async () => {
      const [appointments, testMode] = await Promise.all([
        supabase.rpc("owner_has_appointments"),
        supabase.rpc("is_test_mode"),
      ]);
      // Si la consulta falla, se trata como el caso estricto (fallo seguro).
      return {
        hasAppointments: appointments.error ? true : appointments.data === true,
        dbTestMode: testMode.error ? false : testMode.data === true,
      };
    },
  });
}

export const MFA_PATHS = {
  enroll: "/panel/seguridad/activar",
  verify: "/panel/seguridad/verificar",
} as const;
