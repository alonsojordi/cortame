import { formatDate } from "@cortame/core";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { WeekHoursForm } from "@/components/week-hours-form";
import { Link } from "@/i18n/navigation";
import { requirePanelSession } from "@/server/auth/guard";
import { deleteClosure, saveSalonHours } from "@/server/hours/actions";
import { getSalonHours, listUpcomingClosures } from "@/server/hours/queries";
import { toWeekFormValues } from "@/server/hours/week-form";
import { getSalonAccess } from "@/server/salons/queries";
import { ClosureForm } from "./closure-form";

const NOTICES = ["horario", "cierre", "quitado"] as const;

/** Horario semanal del salón y días de cierre (RF-05). */
export default async function SalonHoursPage({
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

  const [t, tc, hours, closures, query] = await Promise.all([
    getTranslations("hours"),
    getTranslations("closures"),
    getSalonHours(session, salon.id),
    listUpcomingClosures(session, salon.id, salon.timeZone),
    searchParams,
  ]);
  const isOwner = salon.role === "owner";
  const notice = NOTICES.find((n) => n === query.guardado);
  const date = (value: string) => formatDate(value, session.locale);
  const closureLabel = (c: { startsOn: string; endsOn: string }) =>
    c.startsOn === c.endsOn
      ? date(c.startsOn)
      : tc("range", { from: date(c.startsOn), to: date(c.endsOn) });

  return (
    <>
      {notice ? (
        <p className="notice" role="status">
          {t(`saved.${notice}`)}
        </p>
      ) : null}
      <p className="breadcrumb">
        <Link href={`/panel/salones/${salon.id}`}>{salon.name}</Link>
      </p>
      <h1>{t("title")}</h1>

      <section aria-labelledby="week-title" className="stack">
        <h2 id="week-title">{t("weekTitle")}</h2>
        {isOwner ? (
          <>
            <p className="hint">{t("weekHint")}</p>
            <WeekHoursForm
              action={saveSalonHours}
              hidden={{ salonId: salon.id }}
              initial={toWeekFormValues(hours)}
              submitLabel={t("submit")}
            />
          </>
        ) : (
          <>
            <p>{t("readOnly")}</p>
            <dl className="week-summary">
              {hours.map((day) => (
                <div key={day.weekday}>
                  <dt>{t(`weekdays.${day.weekday}`)}</dt>
                  <dd className="numeric">
                    {day.ranges.length === 0
                      ? t("closed")
                      : day.ranges.map((r) => `${r.startsAt}–${r.endsAt}`).join(" · ")}
                  </dd>
                </div>
              ))}
            </dl>
          </>
        )}
      </section>

      <section aria-labelledby="closures-title" className="stack">
        <h2 id="closures-title">{tc("title")}</h2>
        <p className="hint">{tc("hint")}</p>
        {closures.length === 0 ? (
          <p>{tc("empty")}</p>
        ) : (
          <ul className="service-list">
            {closures.map((c) => (
              <li key={c.id} className="closure">
                <p className="service-name">{c.name ?? closureLabel(c)}</p>
                {c.name ? <p className="service-meta">{closureLabel(c)}</p> : null}
                {isOwner ? (
                  <form action={deleteClosure}>
                    <input type="hidden" name="salonId" value={salon.id} />
                    <input type="hidden" name="closureId" value={c.id} />
                    <button className="button-secondary" type="submit">
                      {tc("remove", { name: c.name ?? closureLabel(c) })}
                    </button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {isOwner ? (
          <>
            <h3>{tc("addTitle")}</h3>
            <ClosureForm salonId={salon.id} />
          </>
        ) : null}
      </section>
    </>
  );
}
