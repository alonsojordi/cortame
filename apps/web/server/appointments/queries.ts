import "server-only";
import type { PanelSession } from "../auth/guard";

/** Enlace público del salón: solo hace falta el slug. */
export async function getSalonSlug(session: PanelSession, salonId: string): Promise<string | null> {
  const { data } = await session.supabase
    .from("salons")
    .select("slug")
    .eq("id", salonId)
    .maybeSingle();
  return data?.slug ?? null;
}
