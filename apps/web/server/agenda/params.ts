import { Temporal } from "@cortame/core";
import { z } from "zod";

/** "Todos": la agenda conjunta del salón (RF-20). */
export const ALL_STAFF = "todos";

const agendaSearchSchema = z.object({
  dia: z.iso.date().optional().catch(undefined),
  profesional: z
    .union([z.literal(ALL_STAFF), z.uuid()])
    .optional()
    .catch(undefined),
});

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export interface AgendaParams {
  date: Temporal.PlainDate;
  /** Profesional elegido en la dirección, o undefined si no se eligió. */
  staff?: string;
}

/** Lee ?dia=AAAA-MM-DD&profesional=… de la dirección. Sin día, hoy en el salón. */
export function parseAgendaParams(
  raw: Record<string, string | string[] | undefined>,
  today: Temporal.PlainDate,
): AgendaParams {
  const parsed = agendaSearchSchema.parse({
    dia: first(raw.dia),
    profesional: first(raw.profesional),
  });
  const date = parsed.dia ? Temporal.PlainDate.from(parsed.dia) : today;
  return parsed.profesional ? { date, staff: parsed.profesional } : { date };
}

/**
 * Qué profesional se ve si no se elige ninguno: el propio si la persona es del equipo,
 * el único si solo hay uno y, si no, todos.
 */
export function defaultStaff(staff: { id: string; isMe: boolean }[]): string {
  const me = staff.find((s) => s.isMe);
  if (me) return me.id;
  const [only] = staff;
  return staff.length === 1 && only ? only.id : ALL_STAFF;
}

/** Móvil o no, a partir del User-Agent. Solo sirve para elegir qué se ve por defecto. */
export function isMobileAgent(userAgent: string | null): boolean {
  return /Mobi|Android|iPhone|iPad/i.test(userAgent ?? "");
}

/**
 * En el móvil, sin elegir a nadie, se ve un solo profesional (el propio o el primero) para que
 * quepa la columna; con «Todos» se ven dos columnas y la siguiente asoma (RF-20).
 */
export function defaultStaffFor(staff: { id: string; isMe: boolean }[], mobile: boolean): string {
  const first = staff[0];
  return mobile && first && !staff.some((s) => s.isMe) ? first.id : defaultStaff(staff);
}
