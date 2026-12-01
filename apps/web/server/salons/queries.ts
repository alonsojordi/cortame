import "server-only";
import { z } from "zod";
import type { MembershipRole } from "@cortame/core";
import type { PanelSession } from "../auth/guard";

export const uuidSchema = z.uuid();

export interface SalonAccess {
  id: string;
  name: string;
  defaultLocale: string;
  /** Zona horaria IANA del salón (ADR 0008). */
  timeZone: string;
  role: MembershipRole;
}

/**
 * El salón y el rol de la persona en él. RLS ya impide ver salones ajenos: si no es
 * miembro, devuelve null y la página responde 404 (no se revela si existe).
 */
export async function getSalonAccess(
  session: Pick<PanelSession, "supabase" | "userId">,
  salonId: string,
): Promise<SalonAccess | null> {
  if (!uuidSchema.safeParse(salonId).success) return null;
  const { data } = await session.supabase
    .from("memberships")
    .select("role, salons!inner(id, name, default_locale, time_zone)")
    .eq("salon_id", salonId)
    .eq("user_id", session.userId)
    .maybeSingle();
  if (!data) return null;
  return {
    id: data.salons.id,
    name: data.salons.name,
    defaultLocale: data.salons.default_locale,
    timeZone: data.salons.time_zone,
    role: data.role,
  };
}
