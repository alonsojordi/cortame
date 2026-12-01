import type { ServicePhase } from "../schemas/service";

/**
 * Tramos de un servicio con un profesional (RF-13, RF-14, RF-11).
 *
 * Una fase `active` ocupa al profesional; una `processing` (exposición) lo deja libre para
 * otra cita. Esta función es la misma regla que aplica `app.service_blocks` en Postgres:
 * cualquier cambio aquí exige el mismo cambio allí (y sus tests con las mismas cifras).
 *
 * - El ajuste del profesional (RF-11) se suma a su fase activa más larga (la primera si
 *   empatan), sin dejarla por debajo de 5 minutos.
 * - El margen de limpieza (RF-13) se suma al final de la última fase, que siempre es activa.
 */
export interface PhaseBlock {
  kind: ServicePhase["kind"];
  /** Minutos desde el inicio de la cita hasta el inicio del tramo. */
  offsetMinutes: number;
  minutes: number;
}

export const MIN_PHASE_MINUTES = 5;

export function serviceBlocks(
  phases: readonly ServicePhase[],
  extraMinutes: number,
  bufferMinutes: number,
): PhaseBlock[] {
  let longest = -1;
  phases.forEach((phase, i) => {
    if (phase.kind !== "active") return;
    if (longest === -1 || phase.durationMinutes > (phases[longest]?.durationMinutes ?? 0)) {
      longest = i;
    }
  });

  const blocks: PhaseBlock[] = [];
  let offset = 0;
  phases.forEach((phase, i) => {
    let minutes = phase.durationMinutes;
    if (i === longest) minutes = Math.max(MIN_PHASE_MINUTES, minutes + extraMinutes);
    if (i === phases.length - 1 && phase.kind === "active") minutes += bufferMinutes;
    blocks.push({ kind: phase.kind, offsetMinutes: offset, minutes });
    offset += minutes;
  });
  return blocks;
}

/** Minutos desde el inicio hasta el final del último tramo. */
export function blocksSpan(blocks: readonly PhaseBlock[]): number {
  return blocks.reduce((end, b) => Math.max(end, b.offsetMinutes + b.minutes), 0);
}

/** Minutos que el profesional está realmente ocupado (solo las fases activas). */
export function blocksBusyMinutes(blocks: readonly PhaseBlock[]): number {
  return blocks.filter((b) => b.kind === "active").reduce((sum, b) => sum + b.minutes, 0);
}
