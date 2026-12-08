import { WEEKDAYS, type Weekday } from "@cortame/core";
import type { WeekFormValues } from "@/server/hours/week-form";

/** «Copiar a todos los días» (RF-05): todos los días quedan igual que `from`. */
export function copyDayToWeek(values: WeekFormValues, from: Weekday): WeekFormValues {
  const source = values[from];
  const copy = (): WeekFormValues[Weekday] => ({
    open: source.open,
    split: source.split,
    first: { ...source.first },
    second: { ...source.second },
  });
  return Object.fromEntries(WEEKDAYS.map((day) => [day, copy()])) as WeekFormValues;
}
