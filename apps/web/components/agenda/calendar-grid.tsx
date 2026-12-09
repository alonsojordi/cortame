import type { AgendaWindow } from "@cortame/core";
import { agendaRows, agendaTimeLabels } from "@cortame/core";
import { getTranslations } from "next-intl/server";
import type { ComponentProps } from "react";
import { Link } from "@/i18n/navigation";
import type { AgendaStatus } from "@/server/agenda/queries";

type Href = ComponentProps<typeof Link>["href"];

/** Clase con el color del profesional (globals.css: .prof-0 a .prof-5). */
function profClass(color: number | undefined): string[] {
  return color === undefined ? [] : [`prof-${color}`];
}

export interface CalendarItem {
  key: string;
  row: number;
  span: number;
  lane: number;
  lanes: number;
  href: Href;
  status: AgendaStatus;
  time: string;
  title: string;
  service: string;
  /** Texto extra (el profesional, en la semana con «Todos»). */
  extra?: string;
  /** Color del profesional (0 a 5) si cambia por cita (semana con «Todos»). */
  color?: number;
}

export interface CalendarColumn {
  key: string;
  head: string;
  /** Color del profesional de la columna (0 a 5). El nombre siempre va escrito. */
  color?: number;
  /** Si la cabecera lleva a otra página (en la semana, al día). */
  headHref?: Href;
  current?: boolean;
  blocked: { kind: "off" | "time-off"; row: number; span: number }[];
  items: CalendarItem[];
  /** Hueco que se toca para crear una cita, por fila de inicio (cada 30 minutos). */
  slotHref?: (row: number) => Href | undefined;
  /** Fila de la hora actual, si se está mirando hoy. */
  nowRow?: number;
}

/**
 * Calendario de la agenda (RF-20, docs/05-diseno.md §9): una columna por profesional (día) o por
 * día (semana) y una fila cada 15 minutos. La cabecera y la columna de horas quedan fijas al
 * desplazar. Las posiciones son clases fijas (agenda-grid.css): un <style> con nonce se rompe al
 * navegar entre páginas, porque el nonce cambia en cada petición y la CSP ya no lo admite.
 */
export async function CalendarGrid({
  corner,
  window,
  columns,
}: {
  corner: string;
  window: AgendaWindow;
  columns: CalendarColumn[];
}) {
  const t = await getTranslations("agenda");
  const rows = agendaRows(window);
  const labels = agendaTimeLabels(window);
  const cls = (...names: string[]) => names.join(" ");

  return (
    <div
      className="agenda-scroll"
      data-fit={columns.length <= 2 ? "true" : undefined}
      tabIndex={0}
      role="region"
      aria-label={t("calendar")}
    >
      <div className="agenda-grid">
        <span className="agenda-corner">{corner}</span>
        {labels.map((label) => (
          <span
            key={label.row}
            className={cls("agenda-hour", "numeric", `gr-${label.row}`, "gs-2")}
            aria-hidden="true"
          >
            {label.label}
          </span>
        ))}
        {columns.map((column, index) => {
          const col = `gc-${index + 2}`;
          const slots = Array.from({ length: Math.ceil(rows / 2) }, (_, i) => i * 2 + 1);
          return (
            <section
              key={column.key}
              className={cls("agenda-column", ...profClass(column.color))}
              aria-labelledby={`h-${column.key}`}
            >
              <h3
                id={`h-${column.key}`}
                className="agenda-head"
                aria-current={column.current ? "date" : undefined}
              >
                {column.color !== undefined ? (
                  <span className="staff-dot" aria-hidden="true" />
                ) : null}
                {column.headHref ? <Link href={column.headHref}>{column.head}</Link> : column.head}
              </h3>
              {slots.map((row) => {
                const href = column.slotHref?.(row);
                const slotClass = cls("agenda-slot", col, `gr-${row}`, "gs-2");
                return href ? (
                  <Link
                    key={row}
                    href={href}
                    className={slotClass}
                    tabIndex={-1}
                    aria-hidden="true"
                  />
                ) : (
                  <span key={row} className={slotClass} aria-hidden="true" />
                );
              })}
              {column.blocked.map((b) => (
                <span
                  key={`${b.kind}-${b.row}-${b.span}`}
                  className={cls(
                    b.kind === "off" ? "agenda-off" : "agenda-time-off",
                    col,
                    `gr-${b.row}`,
                    `gs-${b.span}`,
                  )}
                >
                  {b.kind === "time-off" ? t("timeOff") : t("outsideHours")}
                </span>
              ))}
              {column.nowRow ? (
                <span
                  className={cls("agenda-now", col, `gr-${column.nowRow}`)}
                  aria-hidden="true"
                />
              ) : null}
              {column.items.length === 0 ? (
                <p className="visually-hidden">{t("emptyStaff")}</p>
              ) : (
                <ul className="agenda-list">
                  {column.items.map((item) => (
                    <li
                      key={item.key}
                      className={cls(
                        "agenda-item",
                        col,
                        `gr-${item.row}`,
                        `gs-${item.span}`,
                        ...profClass(item.color),
                        ...(item.lanes > 1
                          ? [`gl-${Math.min(item.lane, 5)}-${Math.min(item.lanes, 6)}`]
                          : []),
                      )}
                      data-short={item.span <= 1 ? "true" : undefined}
                    >
                      <Link className="agenda-appt" data-status={item.status} href={item.href}>
                        <span className="agenda-line">
                          <span className="numeric">{item.time}</span>{" "}
                          <span className="agenda-client">{item.title}</span>
                        </span>
                        {item.span >= 2 ? (
                          <span className="agenda-service">{item.service}</span>
                        ) : (
                          <span className="visually-hidden">, {item.service}</span>
                        )}
                        {item.extra && item.span >= 2 ? (
                          <span className="agenda-service">{item.extra}</span>
                        ) : null}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
