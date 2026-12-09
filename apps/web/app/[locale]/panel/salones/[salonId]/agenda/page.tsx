import { Temporal } from "@cortame/core";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { AgendaNav } from "@/components/agenda/agenda-nav";
import { DayGrid } from "@/components/agenda/day-grid";
import { localDate, longDate } from "@/components/booking/format";
import { Link } from "@/i18n/navigation";
import {
  ALL_STAFF,
  defaultStaffFor,
  isMobileAgent,
  parseAgendaParams,
} from "@/server/agenda/params";
import { manageableStaff } from "@/server/agenda/permissions";
import { getAgendaDay } from "@/server/agenda/queries";
import { requirePanelSession } from "@/server/auth/guard";
import { getSalonAccess } from "@/server/salons/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("agenda");
  return { title: t("title") };
}

/**
 * Agenda del día (RF-20): calendario con una columna por profesional. Con muchos, se desliza
 * de lado; la fecha y las horas quedan fijas. Las pastillas de arriba dejan ver solo a uno.
 */
export default async function AgendaDayPage({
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
  const raw = await searchParams;
  const query = parseAgendaParams(raw, today);
  const [t, locale, day] = await Promise.all([
    getTranslations("agenda"),
    getLocale(),
    getAgendaDay(session, salon, query.date),
  ]);
  const selected =
    query.staff && (query.staff === ALL_STAFF || day.staff.some((s) => s.id === query.staff))
      ? query.staff
      : defaultStaffFor(day.staff, isMobileAgent((await headers()).get("user-agent")));
  const shown = selected === ALL_STAFF ? day.staff : day.staff.filter((s) => s.id === selected);
  const appointments = day.appointments.filter((a) => shown.some((s) => s.id === a.staffId));
  const canBook = manageableStaff(salon.role, day.staff).length > 0;
  const created = (Array.isArray(raw.aviso) ? raw.aviso[0] : raw.aviso) === "creada";

  return (
    <div className="agenda agenda-wide">
      {created ? (
        <p className="notice" role="status">
          {t("notice.created")}
        </p>
      ) : null}
      <h1>{t("title")}</h1>
      {day.staff.length === 0 ? (
        <>
          <p>{t("noStaff")}</p>
          <p>
            <Link className="button-primary" href={`/panel/salones/${salon.id}/equipo/nuevo`}>
              {t("addStaff")}
            </Link>
          </p>
        </>
      ) : (
        <>
          <AgendaNav
            salonId={salon.id}
            view="dia"
            date={query.date}
            today={today}
            staff={day.staff}
            selected={selected}
          />
          <div className="agenda-day-head">
            <h2>{longDate(query.date, locale)}</h2>
            {canBook ? (
              <Link
                className="button-primary"
                href={{
                  pathname: `/panel/salones/${salon.id}/agenda/nueva`,
                  query: {
                    dia: query.date.toString(),
                    ...(selected === ALL_STAFF ? {} : { profesional: selected }),
                  },
                }}
              >
                {t("new")}
              </Link>
            ) : null}
          </div>
          {day.closed ? (
            <p className="notice" role="status">
              {t("closed")}
            </p>
          ) : null}
          <p className="hint">
            {appointments.length === 0 ? t("emptyDay") : t("count", { count: appointments.length })}
          </p>
          <DayGrid
            salonId={salon.id}
            date={query.date}
            timeZone={salon.timeZone}
            staff={shown}
            appointments={appointments}
            bookableStaff={manageableStaff(salon.role, day.staff).map((s) => s.id)}
            now={Temporal.Now.instant()}
          />
        </>
      )}
    </div>
  );
}
