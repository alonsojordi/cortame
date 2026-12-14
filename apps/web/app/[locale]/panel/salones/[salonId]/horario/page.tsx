import {
  BOOKING_DAYS_OPTIONS,
  BOOKING_NOTICE_OPTIONS,
  describeNotice,
  formatDate,
} from "@cortame/core";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { InfoTip } from "@/components/info-tip";
import { WeekHoursForm } from "@/components/week-hours-form";
import { Link } from "@/i18n/navigation";
import { requirePanelSession } from "@/server/auth/guard";
import { deleteClosure, saveBookingWindow, saveSalonHours } from "@/server/hours/actions";
import { getBookingWindow, getSalonHours, listUpcomingClosures } from "@/server/hours/queries";
import { toWeekFormValues } from "@/server/hours/week-form";
import { getSalonAccess } from "@/server/salons/queries";
import { ClosureForm } from "./closure-form";
import type { Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pageTitles");
  return { title: t("schedule") };
}

const NOTICES = ["horario", "cierre", "quitado", "ventana"] as const;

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

  const [t, tc, tw, tCommon, hours, window, closures, query] = await Promise.all([
    getTranslations("hours"),
    getTranslations("closures"),
    getTranslations("bookingWindow"),
    getTranslations("common"),
    getSalonHours(session, salon.id),
    getBookingWindow(session, salon.id),
    listUpcomingClosures(session, salon.id, salon.timeZone),
    searchParams,
  ]);
  const isOwner = salon.role === "owner";
  const notice = NOTICES.find((n) => n === query.guardado);
  const date = (value: string) => formatDate(value, session.locale);
  const noticeLabel = (minutes: number) => {
    const n = describeNotice(minutes);
    return n.unit === "none" ? tw("noticeNone") : tw(`notice.${n.unit}`, { value: n.value });
  };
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
      {query.error === "ventana" ? (
        <p className="error" role="alert">
          {tw("error")}
        </p>
      ) : null}
      <p className="breadcrumb">
        <Link href={`/panel/salones/${salon.id}`}>{salon.name}</Link>
      </p>
      <h1>{t("title")}</h1>

      <section aria-labelledby="week-title" className="stack">
        {isOwner ? (
          <InfoTip label={tCommon("moreInfo")} text={t("weekHint")}>
            <h2 id="week-title">{t("weekTitle")}</h2>
          </InfoTip>
        ) : (
          <h2 id="week-title">{t("weekTitle")}</h2>
        )}
        {isOwner ? (
          <>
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

      <section aria-labelledby="window-title" className="stack">
        <InfoTip label={tCommon("moreInfo")} text={tw("hint")}>
          <h2 id="window-title">{tw("title")}</h2>
        </InfoTip>
        {isOwner ? (
          <form action={saveBookingWindow} className="stack">
            <input type="hidden" name="salonId" value={salon.id} />
            <div className="field">
              <label htmlFor="minNoticeMinutes">{tw("minLabel")}</label>
              <p className="hint" id="min-hint">
                {tw("minHint")}
              </p>
              <select
                id="minNoticeMinutes"
                name="minNoticeMinutes"
                defaultValue={String(window.minNoticeMinutes)}
                aria-describedby="min-hint"
              >
                {[...new Set([...BOOKING_NOTICE_OPTIONS, window.minNoticeMinutes])]
                  .sort((a, b) => a - b)
                  .map((minutes) => (
                    <option key={minutes} value={minutes}>
                      {noticeLabel(minutes)}
                    </option>
                  ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="maxDaysAhead">{tw("maxLabel")}</label>
              <select
                id="maxDaysAhead"
                name="maxDaysAhead"
                defaultValue={String(window.maxDaysAhead)}
              >
                {[...new Set([...BOOKING_DAYS_OPTIONS, window.maxDaysAhead])]
                  .sort((a, b) => a - b)
                  .map((days) => (
                    <option key={days} value={days}>
                      {tw("maxOption", { days })}
                    </option>
                  ))}
              </select>
            </div>
            <p>
              <button type="submit" className="button-primary">
                {tw("submit")}
              </button>
            </p>
          </form>
        ) : (
          <dl className="week-summary">
            <div>
              <dt>{tw("minLabel")}</dt>
              <dd>{noticeLabel(window.minNoticeMinutes)}</dd>
            </div>
            <div>
              <dt>{tw("maxLabel")}</dt>
              <dd>{tw("maxOption", { days: window.maxDaysAhead })}</dd>
            </div>
          </dl>
        )}
      </section>

      <section aria-labelledby="closures-title" className="stack">
        <InfoTip label={tCommon("moreInfo")} text={tc("hint")}>
          <h2 id="closures-title">{tc("title")}</h2>
        </InfoTip>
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
