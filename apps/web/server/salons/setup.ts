import "server-only";
import type { PanelSession } from "../auth/guard";

export type SetupStep = "hours" | "solo" | "shared" | "dismiss";

export interface SetupProgress {
  hasServices: boolean;
  hasHours: boolean;
  /** Hay equipo apuntado o el propietario marcó «trabajo solo». */
  hasTeam: boolean;
  hasShared: boolean;
  dismissed: boolean;
}

/** Cuántos pasos quedan por dar: con 0, la lista desaparece sola. */
export function pendingSteps(progress: SetupProgress): number {
  return [progress.hasServices, progress.hasHours, progress.hasTeam, progress.hasShared].filter(
    (done) => !done,
  ).length;
}

/** La lista se enseña mientras falte algo y el propietario no la haya cerrado (RF-47). */
export function showSetup(progress: SetupProgress | null): progress is SetupProgress {
  return progress !== null && !progress.dismissed && pendingSteps(progress) > 0;
}

/**
 * Lo que le falta a un salón para poder recibir reservas (primeros pasos, RF-47). Cada paso
 * se comprueba con una consulta, no con un aviso del navegador. RLS limita la consulta a los
 * salones de quien la hace.
 */
export async function getSetupProgress(
  session: PanelSession,
  salonId: string,
): Promise<SetupProgress> {
  const [services, staff, salon] = await Promise.all([
    session.supabase
      .from("services")
      .select("id", { count: "exact", head: true })
      .eq("salon_id", salonId),
    session.supabase
      .from("staff")
      .select("id", { count: "exact", head: true })
      .eq("salon_id", salonId),
    session.supabase
      .from("salons")
      .select("setup_hours_at, setup_solo_at, setup_shared_at, setup_dismissed_at")
      .eq("id", salonId)
      .maybeSingle(),
  ]);
  const row = salon.data;
  return {
    hasServices: (services.count ?? 0) > 0,
    hasHours: Boolean(row?.setup_hours_at),
    hasTeam: (staff.count ?? 0) > 0 || Boolean(row?.setup_solo_at),
    hasShared: Boolean(row?.setup_shared_at),
    dismissed: Boolean(row?.setup_dismissed_at),
  };
}

/**
 * Marca un paso en el salón. Solo cambia algo si quien llama es propietario con MFA (RLS);
 * un fallo no debe romper la pantalla que lo llama, así que no lanza ni deja nada en los logs
 * (RNF-41: sin datos personales); el paso simplemente sigue pendiente.
 */
export async function markSetupStep(
  supabase: PanelSession["supabase"],
  salonId: string,
  step: SetupStep,
): Promise<void> {
  await supabase.rpc("mark_setup_step", { p_salon_id: salonId, p_step: step });
}
