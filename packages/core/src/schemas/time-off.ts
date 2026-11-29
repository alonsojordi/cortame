import { z } from "zod";
import { MAX_CLOSURE_DAYS } from "./hours";
import {
  compareDates,
  compareTimes,
  daysBetween,
  localToInstant,
  nextDay,
  parseDate,
  parseTime,
  startOfDay,
  type Interval,
} from "../time";

const calendarDate = z.string().refine((v) => parseDate(v) !== null, { message: "date" });
const timeOfDay = z.string().refine((v) => parseTime(v) !== null, { message: "time" });

/**
 * Ausencia o bloqueo de un profesional (RF-12).
 * - Todo el día: de startsOn a endsOn, ambos incluidos.
 * - Unas horas: el día startsOn, de startsAt a endsAt.
 */
export const timeOffSchema = z.discriminatedUnion("allDay", [
  z
    .object({ allDay: z.literal(true), startsOn: calendarDate, endsOn: calendarDate })
    .refine(
      (v) =>
        parseDate(v.endsOn) === null ||
        parseDate(v.startsOn) === null ||
        compareDates(v.startsOn, v.endsOn) <= 0,
      { message: "order", path: ["endsOn"] },
    )
    .refine(
      (v) =>
        parseDate(v.endsOn) === null ||
        parseDate(v.startsOn) === null ||
        daysBetween(v.startsOn, v.endsOn) < MAX_CLOSURE_DAYS,
      { message: "tooLong", path: ["endsOn"] },
    ),
  z
    .object({
      allDay: z.literal(false),
      startsOn: calendarDate,
      startsAt: timeOfDay,
      endsAt: timeOfDay,
    })
    .refine(
      (v) =>
        parseTime(v.startsAt) === null ||
        parseTime(v.endsAt) === null ||
        compareTimes(v.startsAt, v.endsAt) < 0,
      { message: "order", path: ["endsAt"] },
    ),
]);
export type TimeOffInput = z.input<typeof timeOffSchema>;
export type TimeOff = z.output<typeof timeOffSchema>;

/** Tramo real (UTC) de una ausencia, en la zona horaria del salón. Fin excluido. */
export function timeOffInterval(timeOff: TimeOff, timeZone: string): Interval {
  if (timeOff.allDay) {
    return {
      start: startOfDay(timeOff.startsOn, timeZone),
      end: startOfDay(nextDay(timeOff.endsOn), timeZone),
    };
  }
  return {
    start: localToInstant(timeOff.startsOn, timeOff.startsAt, timeZone),
    end: localToInstant(timeOff.startsOn, timeOff.endsAt, timeZone),
  };
}
