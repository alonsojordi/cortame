import { getTranslations } from "next-intl/server";
import type { ComponentProps } from "react";
import { Link } from "@/i18n/navigation";

type Href = ComponentProps<typeof Link>["href"];

export interface WeekListAppointment {
  key: string;
  href: Href;
  time: string;
  client: string;
  service: string;
  /** Profesional, solo cuando se ven todos. */
  staff?: string;
  /** Color del profesional (0 a 5), junto a su nombre. */
  color?: number;
}

export interface WeekListDay {
  key: string;
  head: string;
  headHref: Href;
  current: boolean;
  /** Día anterior al que se abre la lista: va plegado en «Días anteriores». */
  past?: boolean;
  items: WeekListAppointment[];
}

/** Un día de la fila L M X J V S D con la que se salta de un día a otro. */
export interface WeekListJump {
  key: string;
  letter: string;
  number: number;
  label: string;
  href: Href;
  current: boolean;
}

/**
 * La semana en el móvil (RF-20): un día debajo de otro, con la hora grande, y en el mismo orden que la agenda del día: hora, cliente, servicio y profesional.
 * Abre en el día elegido (hoy, por defecto); los anteriores van plegados, y una fila L M X J V S D salta
 * de un día a otro. Con citas simultáneas la rejilla encoge los bloques hasta cortar las horas; una lista
 * no tiene ese problema ni obliga a desplazarse de lado. En pantallas anchas se oculta y se ve
 * la rejilla (globals.css, .week-list-only).
 */
export async function WeekList({ days, jump }: { days: WeekListDay[]; jump: WeekListJump[] }) {
  const t = await getTranslations("agenda");
  const section = (day: WeekListDay) => (
    <section key={day.key} className="appointment-day" aria-labelledby={`lista-${day.key}`}>
      <h2 id={`lista-${day.key}`} aria-current={day.current ? "date" : undefined}>
        <Link href={day.headHref}>{day.head}</Link>
      </h2>
      {day.items.length === 0 ? (
        <p className="hint">{t("emptyDay")}</p>
      ) : (
        <ul className="appointment-list">
          {day.items.map((item) => (
            <li
              key={item.key}
              className={`appointment${item.color === undefined ? "" : ` prof-${item.color}`}`}
            >
              <Link className="appointment-open" href={item.href}>
                <span className="appointment-time">{item.time}</span>
                <span className="appointment-body">
                  <span className="appointment-service">{item.client}</span>
                  <span>{item.service}</span>
                  {item.staff ? (
                    <span>
                      <span className="staff-dot" aria-hidden="true" />
                      {t("with", { staff: item.staff })}
                    </span>
                  ) : null}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
  const past = days.filter((d) => d.past);
  return (
    <div className="week-list-only">
      <nav aria-label={t("daysNav")}>
        <ul className="day-strip">
          {jump.map((d) => (
            <li key={d.key}>
              <Link
                href={d.href}
                aria-label={d.label}
                aria-current={d.current ? "date" : undefined}
              >
                <span aria-hidden="true">{d.letter}</span>
                <span className="numeric" aria-hidden="true">
                  {d.number}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {past.length > 0 ? (
        <details className="fold">
          <summary>{t("pastDays")}</summary>
          {past.map(section)}
        </details>
      ) : null}
      {days.filter((d) => !d.past).map(section)}
    </div>
  );
}
