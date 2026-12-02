import "server-only";
import { salonReportSchema, type SalonReport } from "@cortame/core";
import type { PanelSession } from "../auth/guard";

/**
 * «Cómo va el salón» (RF-72). Los cálculos viven en Postgres (`public.salon_report`, security
 * invoker): solo responde al propietario. Aquí solo se pide y se valida la respuesta.
 * Nada de esto va a logs ni a analítica.
 */
export async function getSalonReport(
  session: Pick<PanelSession, "supabase">,
  salonId: string,
  from: string,
  to: string,
  lapsedWeeks: number,
): Promise<SalonReport | null> {
  const { data, error } = await session.supabase.rpc("salon_report", {
    p_salon_id: salonId,
    p_from: from,
    p_to: to,
    p_absent_weeks: lapsedWeeks,
  });
  if (error) return null;
  const parsed = salonReportSchema.safeParse(data);
  return parsed.success ? parsed.data : null;
}
