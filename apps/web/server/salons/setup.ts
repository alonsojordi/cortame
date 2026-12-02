import "server-only";
import type { PanelSession } from "../auth/guard";

export interface SetupProgress {
  hasServices: boolean;
  hasStaff: boolean;
}

/**
 * Lo que le falta a un salón recién creado para poder recibir reservas (primeros pasos).
 * Solo cuenta filas; RLS limita la consulta a los salones de quien la hace.
 */
export async function getSetupProgress(
  session: PanelSession,
  salonId: string,
): Promise<SetupProgress> {
  const [services, staff] = await Promise.all([
    session.supabase
      .from("services")
      .select("id", { count: "exact", head: true })
      .eq("salon_id", salonId),
    session.supabase
      .from("staff")
      .select("id", { count: "exact", head: true })
      .eq("salon_id", salonId),
  ]);
  return { hasServices: (services.count ?? 0) > 0, hasStaff: (staff.count ?? 0) > 0 };
}
