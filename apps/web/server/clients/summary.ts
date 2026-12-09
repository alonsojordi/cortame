/**
 * Cuentas de una ficha de cliente (RF-24): visitas, ausencias y cancelaciones.
 * Función pura para poder probarla sin base de datos.
 */

export type ClientAppointmentStatus =
  "pending" | "confirmed" | "cancelled" | "completed" | "no_show";

export interface ClientAppointmentLike {
  status: ClientAppointmentStatus;
  startsAt: string;
}

export interface ClientSummary {
  /** Citas que ya han pasado y no se cancelaron ni se faltó a ellas. */
  visits: number;
  noShows: number;
  cancellations: number;
  /** Próxima cita activa (ISO), si la hay. */
  nextAt: string | null;
}

export function summarizeAppointments(
  appointments: readonly ClientAppointmentLike[],
  nowIso: string,
): ClientSummary {
  const now = Date.parse(nowIso);
  let visits = 0;
  let noShows = 0;
  let cancellations = 0;
  let next: string | null = null;
  for (const a of appointments) {
    const start = Date.parse(a.startsAt);
    if (a.status === "no_show") noShows += 1;
    else if (a.status === "cancelled") cancellations += 1;
    else if (start > now) {
      if (next === null || start < Date.parse(next)) next = a.startsAt;
    } else visits += 1;
  }
  return { visits, noShows, cancellations, nextAt: next };
}

/**
 * «Cliente desde»: lo más antiguo entre el alta de la ficha y la primera cita. Las fichas
 * creadas al importar o con la demo pueden tener citas anteriores a su fecha de alta.
 */
export function clientSince(createdAtIso: string, startsAtIso: readonly string[]): string {
  let oldest = Date.parse(createdAtIso);
  let result = createdAtIso;
  for (const s of startsAtIso) {
    const t = Date.parse(s);
    if (t < oldest) {
      oldest = t;
      result = s;
    }
  }
  return result;
}
