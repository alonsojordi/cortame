import "server-only";
import { parseTstzRange, Temporal } from "@cortame/core";
import type { PanelSession } from "../auth/guard";

/** «Ocupado hasta» activo ahora de cada profesional: id → cuándo acaba (ADR 0046). */
export async function getBusyNow(
  session: PanelSession,
  salonId: string,
  now: Temporal.Instant,
): Promise<Map<string, Temporal.Instant>> {
  const { data } = await session.supabase
    .from("time_off")
    .select("staff_id, during")
    .eq("salon_id", salonId)
    .eq("kind", "busy");
  const busy = new Map<string, Temporal.Instant>();
  for (const row of data ?? []) {
    const interval = typeof row.during === "string" ? parseTstzRange(row.during) : null;
    if (!interval || Temporal.Instant.compare(interval.end, now) <= 0) continue;
    busy.set(row.staff_id, interval.end);
  }
  return busy;
}
