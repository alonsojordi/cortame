import { weekStart, type Temporal } from "@cortame/core";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { ALL_STAFF } from "@/server/agenda/params";

type View = "dia" | "semana";

function href(
  salonId: string,
  view: View,
  date: Temporal.PlainDate,
  staff: string,
): { pathname: string; query: Record<string, string> } {
  return {
    pathname: `/panel/salones/${salonId}/agenda${view === "semana" ? "/semana" : ""}`,
    query: { dia: date.toString(), profesional: staff },
  };
}

/**
 * Navegación de la agenda: día o semana, anterior y siguiente, hoy y profesional.
 * Todo son enlaces: el botón de volver del móvil funciona y no hace falta JavaScript.
 */
export async function AgendaNav({
  salonId,
  view,
  date,
  today,
  staff,
  selected,
}: {
  salonId: string;
  view: View;
  date: Temporal.PlainDate;
  today: Temporal.PlainDate;
  staff: { id: string; name: string }[];
  selected: string;
}) {
  const t = await getTranslations("agenda");
  const step = view === "semana" ? { days: 7 } : { days: 1 };
  // En la semana, anterior y siguiente abren el lunes: así no se pliegan días de esa semana.
  const from = view === "semana" ? weekStart(date) : date;
  return (
    <>
      <div className="agenda-controls">
        <nav aria-label={t("viewNav")} className="agenda-nav">
          <Link
            className="button-secondary"
            href={href(salonId, view, from.subtract(step), selected)}
          >
            {view === "semana" ? t("prevWeek") : t("prevDay")}
          </Link>
          <Link
            className="button-secondary"
            href={href(salonId, view, today, selected)}
            aria-current={date.equals(today) ? "date" : undefined}
          >
            {t("today")}
          </Link>
          <Link className="button-secondary" href={href(salonId, view, from.add(step), selected)}>
            {view === "semana" ? t("nextWeek") : t("nextDay")}
          </Link>
        </nav>
        <p className="agenda-switch">
          <Link href={href(salonId, view === "semana" ? "dia" : "semana", date, selected)}>
            {view === "semana" ? t("dayView") : t("weekView")}
          </Link>
        </p>
      </div>
      {staff.length > 1 ? (
        <nav aria-label={t("staffNav")}>
          <ul className="chips">
            {[{ id: ALL_STAFF, name: t("allStaff") }, ...staff].map((s) => (
              <li key={s.id}>
                <Link
                  className="chip"
                  href={href(salonId, view, date, s.id)}
                  aria-current={s.id === selected ? "page" : undefined}
                >
                  {s.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
    </>
  );
}
