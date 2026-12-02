import { Temporal } from "@cortame/core";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { localDate, longDate, timeLabel } from "@/components/booking/format";
import { SubmitButton } from "@/components/submit-button";
import { Link } from "@/i18n/navigation";
import { cancelSeries } from "@/server/agenda/actions";
import { getAgendaSeries } from "@/server/agenda/queries";
import { requirePanelSession } from "@/server/auth/guard";
import { getSalonAccess } from "@/server/salons/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("agenda");
  return { title: t("series.title") };
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

const NOTICES = {
  creada: { key: "series.notices.creada", error: false },
  cancelada: { key: "series.notices.cancelada", error: false },
  forbidden: { key: "errors.forbidden", error: true },
  error: { key: "series.errorGeneric", error: true },
} as const;

/** Instantes ISO de las fechas que no se pudieron reservar (?c=…), validados y acotados. */
function parseConflicts(value: string | undefined): Temporal.Instant[] {
  if (!value) return [];
  const result: Temporal.Instant[] = [];
  for (const part of value.split(",").slice(0, 52)) {
    try {
      result.push(Temporal.Instant.from(part));
    } catch {
      // Un valor manipulado en la URL se ignora.
    }
  }
  return result;
}

/**
 * Serie de citas de un cliente fijo (RF-29): lo que se ha reservado, las fechas que no
 * se han podido (no se fuerzan: se elige otra hora) y la opción de cancelarla entera.
 */
export default async function AgendaSeriesPage({
  params,
  searchParams,
}: {
  params: Promise<{ salonId: string; seriesId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requirePanelSession();
  const { salonId, seriesId } = await params;
  const salon = await getSalonAccess(session, salonId);
  if (!salon) notFound();
  const series = await getAgendaSeries(session, salon.id, seriesId);
  if (!series) notFound();

  const [t, locale, raw] = await Promise.all([
    getTranslations("agenda"),
    getLocale(),
    searchParams,
  ]);
  // ?c= viaja en la URL: solo se aceptan fechas que encajan en la regla de la serie
  // (a k·cada-N-semanas de la primera cita), para que nadie pinte fechas inventadas.
  const firstDay = series.appointments[0]
    ? localDate(series.appointments[0].start, salon.timeZone)
    : null;
  const conflicts = parseConflicts(first(raw.c)).filter((instant) => {
    if (!firstDay) return false;
    const days = localDate(instant, salon.timeZone).since(firstDay, { largestUnit: "days" }).days;
    return days % (series.everyWeeks * 7) === 0 && days !== 0;
  });
  const confirmCancel = first(raw.paso) === "cancelar";
  const avisoKey = first(raw.aviso);
  const notice = avisoKey && avisoKey in NOTICES ? NOTICES[avisoKey as keyof typeof NOTICES] : null;
  const page = `/panel/salones/${salon.id}/agenda/serie/${series.id}`;
  const created = series.appointments.length;

  return (
    <div className="agenda">
      <p className="breadcrumb">
        <Link href={`/panel/salones/${salon.id}/agenda`}>{t("back")}</Link>
      </p>
      {notice ? (
        <p className={notice.error ? "error" : "notice"} role={notice.error ? "alert" : "status"}>
          {t(notice.key)}
        </p>
      ) : null}
      <h1>{confirmCancel ? t("series.cancelTitle") : t("series.title")}</h1>
      <dl className="booking-summary">
        <div>
          <dt>{t("series.client")}</dt>
          <dd>{series.clientName}</dd>
        </div>
        <div>
          <dt>{t("series.service")}</dt>
          <dd>{series.serviceName}</dd>
        </div>
        <div>
          <dt>{t("series.staff")}</dt>
          <dd>{series.staffName}</dd>
        </div>
        <div>
          <dt>{t("series.every")}</dt>
          <dd>{t("repeatWeeks", { count: series.everyWeeks })}</dd>
        </div>
      </dl>

      {confirmCancel ? (
        <>
          <p>{t("series.cancelHint")}</p>
          <div className="manage-actions">
            <form action={cancelSeries}>
              <input type="hidden" name="salonId" value={salon.id} />
              <input type="hidden" name="seriesId" value={series.id} />
              <SubmitButton label={t("series.cancelSubmit")} pendingLabel={t("cancelling")} />
            </form>
            <Link className="button-secondary" href={page}>
              {t("series.back")}
            </Link>
          </div>
        </>
      ) : (
        <>
          {conflicts.length > 0 ? (
            <section aria-labelledby="serie-conflictos">
              <h2 id="serie-conflictos">{t("series.conflictsTitle")}</h2>
              <p className="hint">{t("series.conflictsHint")}</p>
              <p className="hint">
                {t("series.created", { created, total: created + conflicts.length })}
              </p>
              <ul className="choice-list" data-testid="serie-conflictos">
                {conflicts.map((instant) => {
                  const date = localDate(instant, salon.timeZone);
                  return (
                    <li key={instant.toString()}>
                      <span>
                        {longDate(date, locale)},{" "}
                        <span className="numeric">{timeLabel(instant, salon.timeZone)}</span>
                      </span>{" "}
                      <Link
                        href={{
                          pathname: `/panel/salones/${salon.id}/agenda/nueva`,
                          query: { dia: date.toString() },
                        }}
                      >
                        {t("series.pickOther")}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}
          <section aria-labelledby="serie-citas">
            <h2 id="serie-citas">{t("series.appointmentsTitle")}</h2>
            <ul className="choice-list" data-testid="serie-citas">
              {series.appointments.map((a) => {
                const date = localDate(a.start, salon.timeZone);
                return (
                  <li key={a.id}>
                    <Link href={`/panel/salones/${salon.id}/agenda/cita/${a.id}`}>
                      {longDate(date, locale)},{" "}
                      <span className="numeric">{timeLabel(a.start, salon.timeZone)}</span>
                    </Link>{" "}
                    <span className="hint">{t(`status.${a.status as "pending"}`)}</span>
                  </li>
                );
              })}
            </ul>
          </section>
          <p>
            <Link
              className="button-secondary"
              href={{ pathname: page, query: { paso: "cancelar" } }}
            >
              {t("series.cancel")}
            </Link>
          </p>
        </>
      )}
    </div>
  );
}
