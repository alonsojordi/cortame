import { Temporal, weekStart } from "@cortame/core";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { AgendaNav } from "@/components/agenda/agenda-nav";
import { localDate, longDate, timeLabel } from "@/components/booking/format";
import { Link } from "@/i18n/navigation";
import { ALL_STAFF, defaultStaff, parseAgendaParams } from "@/server/agenda/params";
import { getAgendaDay, getAgendaWeek } from "@/server/agenda/queries";
import { requirePanelSession } from "@/server/auth/guard";
import { getSalonAccess } from "@/server/salons/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("agenda");
  return { title: t("weekTitle") };
}

/**
 * Agenda de la semana (RF-20), de lunes a domingo. Es una lista por día, que en el móvil se
 * lee de arriba abajo sin deslizar; cada día lleva a su rejilla.
 */
export default async function AgendaWeekPage({
  params,
  searchParams,
}: {
  params: Promise<{ salonId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requirePanelSession();
  const { salonId } = await params;
  const salon = await getSalonAccess(session, salonId);
  if (!salon) notFound();

  const today = localDate(Temporal.Now.instant(), salon.timeZone);
  const query = parseAgendaParams(await searchParams, today);
  const monday = weekStart(query.date);
  const [t, locale, day, week] = await Promise.all([
    getTranslations("agenda"),
    getLocale(),
    // El equipo activo sale de la agenda del día: mismo filtro que la vista de día.
    getAgendaDay(session, salon, query.date),
    getAgendaWeek(session, salon, monday),
  ]);
  const selected =
    query.staff && (query.staff === ALL_STAFF || day.staff.some((s) => s.id === query.staff))
      ? query.staff
      : defaultStaff(day.staff);
  const staffName = new Map(day.staff.map((s) => [s.id, s.name]));
  const days = Array.from({ length: 7 }, (_, i) => monday.add({ days: i }));
  const appointments = week.filter((a) => selected === ALL_STAFF || a.staffId === selected);

  return (
    <div className="agenda">
      <p className="breadcrumb">
        <Link href={`/panel/salones/${salon.id}`}>{salon.name}</Link>
      </p>
      <h1>{t("weekTitle")}</h1>
      <AgendaNav
        salonId={salon.id}
        view="semana"
        date={query.date}
        today={today}
        staff={day.staff}
        selected={selected}
      />
      <p className="hint">
        {t("weekOf", {
          from: longDate(days[0] ?? monday, locale),
          to: longDate(days[6] ?? monday, locale),
        })}
      </p>
      {days.map((date) => {
        const list = appointments.filter((a) => localDate(a.start, salon.timeZone).equals(date));
        const id = `dia-${date.toString()}`;
        return (
          <section key={id} className="appointment-day" aria-labelledby={id}>
            <h2 id={id}>
              <Link
                href={{
                  pathname: `/panel/salones/${salon.id}/agenda`,
                  query: { dia: date.toString(), profesional: selected },
                }}
                aria-current={date.equals(today) ? "date" : undefined}
              >
                {longDate(date, locale)}
              </Link>
            </h2>
            {list.length === 0 ? (
              <p className="hint">{t("emptyDay")}</p>
            ) : (
              <ul className="appointment-list">
                {list.map((a) => (
                  <li key={a.id} className="appointment">
                    <span className="appointment-time">{timeLabel(a.start, salon.timeZone)}</span>
                    <span className="appointment-body">
                      <Link href={`/panel/salones/${salon.id}/agenda/cita/${a.id}`}>
                        {a.clientName}
                      </Link>
                      <span className="appointment-service">{a.serviceName}</span>
                      {selected === ALL_STAFF ? (
                        <span>{t("with", { staff: staffName.get(a.staffId) ?? "" })}</span>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
