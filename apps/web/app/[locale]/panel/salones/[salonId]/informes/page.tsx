import {
  LAPSED_WEEK_OPTIONS,
  parseLapsedWeeks,
  parseReportPeriod,
  REPORT_PERIODS,
  reportRange,
  Temporal,
} from "@cortame/core";
import type { Metadata } from "next";
import { formatNumber } from "@cortame/i18n";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { localDate, longDate } from "@/components/booking/format";
import { InfoTip } from "@/components/info-tip";
import { OccupancyChart } from "@/components/reports/occupancy-chart";
import { Link } from "@/i18n/navigation";
import { requirePanelSession } from "@/server/auth/guard";
import { getSalonReport } from "@/server/reports/queries";
import { getSalonAccess } from "@/server/salons/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("reports");
  return { title: t("title") };
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * «Cómo va el salón» (RF-72): cuatro respuestas para el propietario, sin ingresos porque no
 * hay cobros registrados. Solo el propietario (los profesionales y recepción ven un 404, como
 * cualquier sección que no es suya).
 */
export default async function ReportsPage({
  params,
  searchParams,
}: {
  params: Promise<{ salonId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requirePanelSession();
  const { salonId } = await params;
  const salon = await getSalonAccess(session, salonId);
  if (!salon || salon.role !== "owner") notFound();

  const raw = await searchParams;
  const period = parseReportPeriod(first(raw.periodo));
  const weeks = parseLapsedWeeks(first(raw.semanas));
  const today = localDate(Temporal.Now.instant(), salon.timeZone);
  const range = reportRange(period, today);
  // Lo que queda libre de hoy al domingo, para cada profesional (4.3).
  const sunday = today.add({ days: 7 - today.dayOfWeek });
  const [t, tCommon, locale, report, rest] = await Promise.all([
    getTranslations("reports"),
    getTranslations("common"),
    getLocale(),
    getSalonReport(session, salon.id, range.from.toString(), range.to.toString(), weeks),
    getSalonReport(session, salon.id, today.toString(), sunday.toString(), weeks),
  ]);
  const freeRest = new Map(
    (rest?.occupancy ?? []).map((o) => [
      o.staff_id,
      Math.max(0, o.available_minutes - o.booked_minutes),
    ]),
  );
  const base = `/panel/salones/${salon.id}`;
  const page = `${base}/informes`;

  return (
    <>
      <p className="breadcrumb">
        <Link href={base}>{salon.name}</Link>
      </p>
      <h1>{t("title")}</h1>
      <nav aria-label={t("periodLabel")}>
        <ul className="report-periods">
          {REPORT_PERIODS.map((p) => (
            <li key={p}>
              <Link
                href={{ pathname: page, query: { periodo: p, semanas: String(weeks) } }}
                aria-current={p === period ? "true" : undefined}
              >
                {t(`period.${p}`)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <p className="hint">
        {t("range", {
          from: longDate(range.from, locale),
          to: longDate(range.to, locale),
        })}
      </p>

      {report === null ? (
        <p className="error" role="alert">
          {t("error")}
        </p>
      ) : (
        <>
          <section className="report-section" aria-labelledby="ocupacion">
            <h2 id="ocupacion">{t("occupancyTitle")}</h2>
            {report.occupancy.length === 0 ? (
              <p>{t("noStaff")}</p>
            ) : (
              <OccupancyChart
                rows={report.occupancy.map((o) => ({
                  id: o.staff_id,
                  name: o.name,
                  bookedMinutes: o.booked_minutes,
                  availableMinutes: o.available_minutes,
                  freeRestMinutes: rest ? freeRest.get(o.staff_id) : undefined,
                }))}
              />
            )}
          </section>

          <section className="report-section" aria-labelledby="ausencias">
            <InfoTip label={tCommon("moreInfo")} text={t("absencesHint")}>
              <h2 id="ausencias">{t("absencesTitle")}</h2>
            </InfoTip>
            {report.absences.base === 0 ? (
              <p>{t("absencesEmpty")}</p>
            ) : (
              <>
                <p data-testid="absences-summary">
                  {t("absencesSummary", {
                    noShow: report.absences.no_show,
                    late: report.absences.late_cancellations,
                    base: report.absences.base,
                    percent: formatNumber(locale, report.absences.percent ?? 0),
                  })}
                </p>
              </>
            )}
          </section>

          <section className="report-section" aria-labelledby="servicios">
            <h2 id="servicios">{t("servicesTitle")}</h2>
            {report.services.length === 0 ? (
              <p>{t("servicesEmpty")}</p>
            ) : (
              <ol className="visit-list" data-testid="top-services">
                {report.services.map((s) => (
                  <li key={s.name}>
                    <span>{s.name}</span>
                    <span className="numeric">{t("times", { count: s.count })}</span>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section className="report-section" aria-labelledby="no-vuelven">
            <InfoTip label={tCommon("moreInfo")} text={t("lapsedHint", { weeks })}>
              <h2 id="no-vuelven">{t("lapsedTitle")}</h2>
            </InfoTip>
            <ul className="report-periods">
              {LAPSED_WEEK_OPTIONS.map((n) => (
                <li key={n}>
                  <Link
                    href={{ pathname: page, query: { periodo: period, semanas: String(n) } }}
                    aria-current={n === weeks ? "true" : undefined}
                  >
                    {t("weeksOption", { count: n })}
                  </Link>
                </li>
              ))}
            </ul>
            {report.lapsed_clients.length === 0 ? (
              <p>{t("lapsedEmpty")}</p>
            ) : (
              <ul className="visit-list" data-testid="lapsed-clients">
                {report.lapsed_clients.map((c) => (
                  <li key={c.client_id}>
                    <Link href={`${base}/clientes/${c.client_id}`}>{c.name}</Link>
                    <span className="hint">
                      {t("lastVisit", {
                        date: longDate(
                          localDate(Temporal.Instant.from(c.last_visit), salon.timeZone),
                          locale,
                        ),
                      })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <p className="hint">{t("noRevenue")}</p>
        </>
      )}
    </>
  );
}
