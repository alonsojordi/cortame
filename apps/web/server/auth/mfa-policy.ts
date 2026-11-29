/**
 * Regla de la MFA de propietarios (RNF-01, ADR 0007 y ADR 0010), sin acceso a datos para
 * poder probarla. La base de datos aplica la misma regla en app.owner_mfa_ok().
 *
 * - "verify": tiene un factor activado y la sesión solo ha pasado el enlace mágico (aal1).
 * - "enroll": no la ha activado y ya no se puede aplazar: algún salón suyo tiene citas y el
 *   modo prueba no está encendido en la web y en la base de datos a la vez.
 * - "suggest": no la ha activado y aún se puede aplazar. El panel se lo recuerda.
 * - "none": no es owner ni administrador, o ya está en aal2.
 */
export type MfaRequirement = "none" | "suggest" | "enroll" | "verify";

export interface MfaFacts {
  /** Es owner de algún salón o administrador de la plataforma. */
  needsMfa: boolean;
  currentLevel: string | null | undefined;
  nextLevel: string | null | undefined;
  /** Lo calcula la base de datos solo si hace falta (sin factor y en aal1). */
  deferral: () => Promise<{ hasAppointments: boolean; dbTestMode: boolean }>;
  webTestMode: boolean;
}

export async function decideMfaRequirement(facts: MfaFacts): Promise<MfaRequirement> {
  if (!facts.needsMfa) return "none";
  if (facts.currentLevel === "aal2") return "none";
  if (facts.nextLevel === "aal2") return "verify";
  const { hasAppointments, dbTestMode } = await facts.deferral();
  // Si la web y la base de datos no coinciden, gana la más estricta: así la web nunca deja
  // aplazar algo que la base de datos rechazaría.
  const deferrable = !hasAppointments || (facts.webTestMode && dbTestMode);
  return deferrable ? "suggest" : "enroll";
}
