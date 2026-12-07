import {
  agendaRowInstant,
  agendaWindow,
  placeOnAgenda,
  Temporal,
  type Interval,
} from "@cortame/core";
import { getLocale } from "next-intl/server";
import { timeLabel } from "@/components/booking/format";
import type { AgendaAppointment, AgendaStaff } from "@/server/agenda/queries";
import { CalendarGrid, type CalendarColumn } from "./calendar-grid";

/** Huecos de un día en los que el profesional no trabaja: lo que queda fuera de `open`. */
function closedGaps(date: Temporal.PlainDate, timeZone: string, open: Interval[]): Interval[] {
  const dayStart = date.toZonedDateTime({ timeZone }).toInstant();
  const dayEnd = date.add({ days: 1 }).toZonedDateTime({ timeZone }).toInstant();
  const gaps: Interval[] = [];
  let cursor = dayStart;
  for (const range of open) {
    if (Temporal.Instant.compare(range.start, cursor) > 0)
      gaps.push({ start: cursor, end: range.start });
    if (Temporal.Instant.compare(range.end, cursor) > 0) cursor = range.end;
  }
  if (Temporal.Instant.compare(dayEnd, cursor) > 0) gaps.push({ start: cursor, end: dayEnd });
  return gaps;
}

/**
 * Calendario de un día (RF-20, docs/05-diseno.md §9): una columna por profesional y una fila cada
 * 15 minutos. Tocar un hueco libre de quien se puede apuntar abre «Nueva cita» con esa hora.
 */
export async function DayGrid({
  salonId,
  date,
  timeZone,
  staff,
  appointments,
  bookableStaff,
  now,
}: {
  salonId: string;
  date: Temporal.PlainDate;
  timeZone: string;
  staff: AgendaStaff[];
  appointments: AgendaAppointment[];
  /** Profesionales a los que la persona puede apuntar citas. */
  bookableStaff: string[];
  now: Temporal.Instant;
}) {
  const locale = await getLocale();
  const window = agendaWindow(
    date,
    timeZone,
    staff.flatMap((s) => s.open),
    appointments,
  );
  // La línea de la hora actual solo sale al mirar hoy.
  const nowAt = date.equals(now.toZonedDateTimeISO(timeZone).toPlainDate())
    ? placeOnAgenda({ start: now, end: now.add({ minutes: 1 }) }, date, timeZone, window)
    : null;

  const columns: CalendarColumn[] = staff.map((member) => ({
    key: member.id,
    head: member.name,
    color: member.color,
    nowRow: nowAt?.row,
    blocked: [
      ...closedGaps(date, timeZone, member.open).map((i) => ({
        interval: i,
        kind: "off" as const,
      })),
      ...member.timeOff.map((i) => ({ interval: i, kind: "time-off" as const })),
    ].flatMap(({ interval, kind }) => {
      const at = placeOnAgenda(interval, date, timeZone, window);
      return at ? [{ kind, row: at.row, span: at.span }] : [];
    }),
    items: appointments
      .filter((a) => a.staffId === member.id)
      .flatMap((a) => {
        const at = placeOnAgenda(a, date, timeZone, window);
        return at
          ? [
              {
                key: a.id,
                row: at.row,
                span: at.span,
                lane: 0,
                lanes: 1,
                href: `/panel/salones/${salonId}/agenda/cita/${a.id}`,
                status: a.status,
                time: timeLabel(a.start, timeZone),
                title: a.clientName,
                service: a.serviceName,
              },
            ]
          : [];
      }),
    slotHref: bookableStaff.includes(member.id)
      ? (row: number) => ({
          pathname: `/panel/salones/${salonId}/agenda/nueva`,
          query: {
            dia: date.toString(),
            profesional: member.id,
            hora: agendaRowInstant(date, timeZone, window, row).toString(),
          },
        })
      : undefined,
  }));

  return (
    <CalendarGrid
      corner={date.toLocaleString(locale, { weekday: "short", day: "numeric" })}
      window={window}
      columns={columns}
    />
  );
}
