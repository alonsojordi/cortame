import {
  agendaRows,
  agendaTimeLabels,
  agendaWindow,
  placeOnAgenda,
  Temporal,
  type Interval,
} from "@cortame/core";
import { getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { timeLabel } from "@/components/booking/format";
import { Link } from "@/i18n/navigation";
import type { AgendaAppointment, AgendaStaff } from "@/server/agenda/queries";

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
 * Rejilla de un día de la agenda (RF-20, docs/05-diseno.md §9): una columna por profesional
 * y una fila cada 15 minutos. Las posiciones salen de @cortame/core; como la CSP no deja
 * estilos en línea, van en una hoja <style> con el nonce de la petición.
 */
export async function DayGrid({
  salonId,
  date,
  timeZone,
  staff,
  appointments,
}: {
  salonId: string;
  date: Temporal.PlainDate;
  timeZone: string;
  staff: AgendaStaff[];
  appointments: AgendaAppointment[];
}) {
  const t = await getTranslations("agenda");
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const window = agendaWindow(
    date,
    timeZone,
    staff.flatMap((s) => s.open),
    appointments,
  );
  const rows = agendaRows(window);
  const rules: string[] = [];
  const place = (row: number, span: number, column: number) => {
    const key = String(rules.length + 1);
    // +1: la primera fila de la rejilla es la de los nombres.
    rules.push(
      `.agenda-grid [data-k="${key}"]{grid-row:${row + 1}/span ${span};grid-column:${column}}`,
    );
    return key;
  };

  const labels = agendaTimeLabels(window).map((l) => ({ ...l, k: place(l.row, 2, 1) }));
  const columns = staff.map((member, index) => {
    const column = index + 2;
    const items = appointments
      .filter((a) => a.staffId === member.id)
      .flatMap((a) => {
        const at = placeOnAgenda(a, date, timeZone, window);
        return at ? [{ appointment: a, k: place(at.row, at.span, column), span: at.span }] : [];
      });
    const blocked = [
      ...closedGaps(date, timeZone, member.open).map((i) => ({
        interval: i,
        kind: "off" as const,
      })),
      ...member.timeOff.map((i) => ({ interval: i, kind: "time-off" as const })),
    ].flatMap(({ interval, kind }) => {
      const at = placeOnAgenda(interval, date, timeZone, window);
      return at ? [{ kind, k: place(at.row, at.span, column) }] : [];
    });
    return { member, column, items, blocked, headerK: place(0, 1, column) };
  });

  rules.push(
    `.agenda-grid{grid-template-columns:auto repeat(${staff.length},minmax(9rem,1fr));grid-template-rows:auto repeat(${rows},var(--agenda-row))}`,
  );

  return (
    <div className="agenda-scroll">
      <style nonce={nonce}>{rules.join("\n")}</style>
      <div className="agenda-grid">
        {labels.map((label) => (
          <span key={label.k} data-k={label.k} className="agenda-hour numeric" aria-hidden="true">
            {label.label}
          </span>
        ))}
        {columns.map(({ member, items, blocked, headerK }) => (
          <section key={member.id} className="agenda-column" aria-labelledby={`p-${member.id}`}>
            <h3 id={`p-${member.id}`} data-k={headerK} className="agenda-staff">
              {member.name}
            </h3>
            {blocked.map((b) => (
              <span
                key={b.k}
                data-k={b.k}
                className={b.kind === "off" ? "agenda-off" : "agenda-time-off"}
              >
                {b.kind === "time-off" ? t("timeOff") : t("outsideHours")}
              </span>
            ))}
            {items.length === 0 ? (
              <p className="visually-hidden">{t("emptyStaff")}</p>
            ) : (
              <ul className="agenda-list">
                {items.map(({ appointment, k, span }) => (
                  <li
                    key={appointment.id}
                    data-k={k}
                    className="agenda-item"
                    data-short={span === 1 ? "true" : undefined}
                  >
                    <Link
                      className="agenda-appt"
                      data-status={appointment.status}
                      href={`/panel/salones/${salonId}/agenda/cita/${appointment.id}`}
                    >
                      <span className="numeric">{timeLabel(appointment.start, timeZone)}</span>{" "}
                      <span className="agenda-client">{appointment.clientName}</span>
                      {span > 1 ? (
                        <span className="agenda-service">{appointment.serviceName}</span>
                      ) : (
                        <span className="visually-hidden">, {appointment.serviceName}</span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
