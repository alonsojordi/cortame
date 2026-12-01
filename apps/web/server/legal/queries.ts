import "server-only";
import { PROCESSING_AGREEMENT_VERSION } from "@cortame/core";
import type { PanelSession } from "../auth/guard";

export interface AcceptedAgreement {
  version: string;
  /** Instante ISO 8601 en UTC. */
  acceptedAt: string;
}

/**
 * La aceptación de la versión vigente del contrato de encargo (RGPD art. 28, ADR 0018).
 * RLS: solo la ve el propietario del salón; para cualquier otra persona es null.
 */
export async function getAcceptedAgreement(
  session: PanelSession,
  salonId: string,
): Promise<AcceptedAgreement | null> {
  const { data } = await session.supabase
    .from("processing_agreements")
    .select("version, accepted_at")
    .eq("salon_id", salonId)
    .eq("version", PROCESSING_AGREEMENT_VERSION)
    .maybeSingle();
  return data ? { version: data.version, acceptedAt: data.accepted_at } : null;
}
