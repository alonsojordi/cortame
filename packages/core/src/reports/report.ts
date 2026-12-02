import { z } from "zod";
import type { Temporal } from "../time";

/**
 * «Cómo va el salón» (RF-72): los periodos que ofrece la pantalla y la forma del informe que
 * calcula Postgres (`public.salon_report`). Los cálculos viven en la base de datos; aquí solo
 * se eligen las fechas (en la zona del salón) y se valida lo que vuelve.
 */

export const REPORT_PERIODS = ["semana", "mes", "trimestre"] as const;
export type ReportPeriod = (typeof REPORT_PERIODS)[number];
export const DEFAULT_REPORT_PERIOD: ReportPeriod = "semana";

/** Semanas sin venir a partir de las cuales un cliente «no vuelve». */
export const LAPSED_WEEK_OPTIONS = [4, 8, 12] as const;
export const DEFAULT_LAPSED_WEEKS = 8;

export function parseReportPeriod(value: string | undefined): ReportPeriod {
  return REPORT_PERIODS.find((p) => p === value) ?? DEFAULT_REPORT_PERIOD;
}

export function parseLapsedWeeks(value: string | undefined): number {
  return LAPSED_WEEK_OPTIONS.find((n) => String(n) === value) ?? DEFAULT_LAPSED_WEEKS;
}

/**
 * Primer y último día del periodo, ambos incluidos, en el calendario del salón.
 * - semana: de lunes a domingo de la semana de `today`;
 * - mes: el mes natural de `today`;
 * - trimestre: los últimos tres meses, hasta hoy.
 */
export function reportRange(
  period: ReportPeriod,
  today: Temporal.PlainDate,
): { from: Temporal.PlainDate; to: Temporal.PlainDate } {
  switch (period) {
    case "semana": {
      const from = today.subtract({ days: today.dayOfWeek - 1 });
      return { from, to: from.add({ days: 6 }) };
    }
    case "mes":
      return {
        from: today.with({ day: 1 }),
        to: today.with({ day: today.daysInMonth }),
      };
    case "trimestre":
      return { from: today.subtract({ months: 3 }).add({ days: 1 }), to: today };
  }
}

const count = z.number().int().nonnegative();

export const salonReportSchema = z.object({
  occupancy: z.array(
    z.object({
      staff_id: z.uuid(),
      name: z.string(),
      available_minutes: count,
      booked_minutes: count,
    }),
  ),
  absences: z.object({
    base: count,
    no_show: count,
    late_cancellations: count,
    /** null cuando no hay citas con las que comparar: nunca un cero inventado. */
    percent: z.number().nullable(),
  }),
  services: z.array(z.object({ name: z.string(), count })),
  lapsed_clients: z.array(
    z.object({
      client_id: z.uuid(),
      name: z.string(),
      last_visit: z.iso.datetime({ offset: true }),
    }),
  ),
});
export type SalonReport = z.infer<typeof salonReportSchema>;

/** Porcentaje de ocupación (0-100, entero) o null si el profesional no tiene horas disponibles. */
export function occupancyPercent(booked: number, available: number): number | null {
  if (available <= 0) return null;
  return Math.min(100, Math.round((booked * 100) / available));
}
