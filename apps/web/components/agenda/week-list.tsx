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
  items: WeekListAppointment[];
}

/**
 * La semana en el móvil (RF-20): un día debajo de otro, con la hora grande como en «Próximas
 * citas». Con citas simultáneas la rejilla encoge los bloques hasta cortar las horas; una lista
 * no tiene ese problema ni obliga a desplazarse de lado. En pantallas anchas se oculta y se ve
 * la rejilla (globals.css, .week-list-only).
 */
export async function WeekList({ days }: { days: WeekListDay[] }) {
  const t = await getTranslations("agenda");
  return (
    <div className="week-list-only">
      {days.map((day) => (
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
                      <span className="appointment-service">{item.service}</span>
                      {item.staff ? (
                        <span>
                          <span className="staff-dot" aria-hidden="true" />
                          {t("with", { staff: item.staff })}
                        </span>
                      ) : null}
                      <span>{item.client}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
