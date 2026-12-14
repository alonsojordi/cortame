import { formatDate, type Weekday } from "@cortame/core";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { InfoTip } from "@/components/info-tip";
import { WeekHoursForm } from "@/components/week-hours-form";
import { Link } from "@/i18n/navigation";
import { requirePanelSession } from "@/server/auth/guard";
import { deleteTimeOff, saveStaffHours } from "@/server/hours/actions";
import { getSalonHours, getStaffHours, listUpcomingTimeOff } from "@/server/hours/queries";
import { summarizeWeek, toWeekFormValues } from "@/server/hours/week-form";
import { getSalonAccess } from "@/server/salons/queries";
import { getStaff } from "@/server/staff/queries";
import { TimeOffForm } from "./time-off-form";
import type { Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pageTitles");
  return { title: t("staffHours") };
}

const NOTICES = ["horario", "ausencia", "quitada"] as const;

/** Horario de un profesional, descansos y ausencias (RF-12). */
export default async function StaffHoursPage({
  params,
  searchParams,
}: {
  params: Promise<{ salonId: string; staffId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requirePanelSession();
  const { salonId, staffId } = await params;
  const salon = await getSalonAccess(session, salonId);
  if (!salon) notFound();
  const staff = await getStaff(session, salon.id, staffId);
  if (!staff) notFound();

  const [t, th, tStaff, tCommon, salonHours, staffHours, timeOff, query] = await Promise.all([
    getTranslations("timeOff"),
    getTranslations("hours"),
    getTranslations("staff"),
    getTranslations("common"),
    getSalonHours(session, salon.id),
    getStaffHours(session, salon.id, staff.id),
    listUpcomingTimeOff(session, salon.id, staff.id, salon.timeZone),
    searchParams,
  ]);
  if (!staffHours) notFound();
  const isOwner = salon.role === "owner";
  const notice = NOTICES.find((n) => n === query.guardado);

  const dayName = (d: Weekday) => th(`weekdays.${d}`);
  const dayRange = (from: string, to: string) => th("dayRange", { from, to });
  const salonSummary = summarizeWeek(salonHours, dayName, dayRange).join(" · ") || th("allClosed");
  const ownSummary =
    summarizeWeek(staffHours.days, dayName, dayRange).join(" · ") || th("allClosed");

  const date = (value: string) => formatDate(value, session.locale);
  const timeOffLabel = (row: (typeof timeOff)[number]) =>
    row.allDay
      ? row.startsOn === row.endsOn
        ? date(row.startsOn)
        : t("rangeDays", { from: date(row.startsOn), to: date(row.endsOn) })
      : t("rangeHours", { day: date(row.startsOn), from: row.startsAt, to: row.endsAt });

  return (
    <>
      {notice ? (
        <p className="notice" role="status">
          {t(`saved.${notice}`)}
        </p>
      ) : null}
      <p className="breadcrumb">
        <Link href={`/panel/salones/${salon.id}/equipo`}>{tStaff("title")}</Link>
      </p>
      <h1>{t("title", { name: staff.name })}</h1>

      <section aria-labelledby="week-title" className="stack">
        <h2 id="week-title">{th("weekTitle")}</h2>
        {isOwner ? (
          <WeekHoursForm
            action={saveStaffHours}
            hidden={{ salonId: salon.id, staffId: staff.id }}
            initial={toWeekFormValues(staffHours.custom ? staffHours.days : salonHours)}
            submitLabel={th("submit")}
            inherit={{ custom: staffHours.custom, salonSummary }}
          />
        ) : (
          <p className="numeric">
            {staffHours.custom ? ownSummary : th("sameAsSalon", { hours: salonSummary })}
          </p>
        )}
      </section>

      <section aria-labelledby="timeoff-title" className="stack">
        <InfoTip label={tCommon("moreInfo")} text={t("hint")}>
          <h2 id="timeoff-title">{t("listTitle")}</h2>
        </InfoTip>
        {timeOff.length === 0 ? (
          <p>{t("empty")}</p>
        ) : (
          <ul className="service-list">
            {timeOff.map((row) => (
              <li key={row.id} className="closure">
                <p className="service-name">{timeOffLabel(row)}</p>
                {isOwner ? (
                  <form action={deleteTimeOff}>
                    <input type="hidden" name="salonId" value={salon.id} />
                    <input type="hidden" name="staffId" value={staff.id} />
                    <input type="hidden" name="timeOffId" value={row.id} />
                    <button className="button-secondary" type="submit">
                      {t("remove", { label: timeOffLabel(row) })}
                    </button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {isOwner ? (
          <>
            <h3>{t("addTitle")}</h3>
            <TimeOffForm salonId={salon.id} staffId={staff.id} />
          </>
        ) : null}
      </section>
    </>
  );
}
