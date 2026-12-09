import { Temporal } from "@cortame/core";
import { getLocale, getTranslations } from "next-intl/server";
import { AttendanceButtons } from "@/components/agenda/attendance-buttons";
import { BusyControl } from "@/components/agenda/busy-control";
import { longDate, timeLabel } from "@/components/booking/format";
import { Link } from "@/i18n/navigation";
import { attendanceActions } from "@/server/agenda/permissions";
import type { AgendaAppointment, AgendaStaff } from "@/server/agenda/queries";
import { todaySummary } from "@/server/agenda/today";

/**
 * "Hoy" en el inicio del salón (propuesta C2, RF-26): la cita de ahora en grande, la
 * siguiente, tres cifras del día y los atajos para apuntar una cita o abrir la agenda.
 */
export async function TodayPanel({
  salonId,
  timeZone,
  staff,
  appointments,
  canBook,
  nextLater = null,
  hasFirstSteps = false,
  busy,
}: {
  salonId: string;
  timeZone: string;
  /** Profesionales cuya agenda se enseña (todos, o solo la propia). */
  staff: AgendaStaff[];
  appointments: AgendaAppointment[];
  canBook: boolean;
  /** Cuando hoy no queda nada: la próxima cita de otro día. */
  nextLater?: AgendaAppointment | null;
  /** Si los primeros pasos ya llevan el botón principal, aquí no hay otro. */
  hasFirstSteps?: boolean;
  /** «Ocupado hasta»: quién está ocupado ahora y hasta cuándo (ADR 0047). */
  busy: Map<string, Temporal.Instant>;
}) {
  const [t, tAttendance, locale] = await Promise.all([
    getTranslations("today"),
    getTranslations("attendance"),
    getLocale(),
  ]);
  const now = Temporal.Now.instant();
  const today = now.toZonedDateTimeISO(timeZone).toPlainDate();
  const summary = todaySummary(appointments, staff, now);
  // Un solo botón principal por pantalla (ADR 0045): primeros pasos, luego «Ha llegado» de la
  // primera cita que lo tenga y, si no hay ninguno, «Nueva cita».
  const primaryId = hasFirstSteps
    ? null
    : ([...summary.now, ...(summary.next ? [summary.next] : [])].find((a) =>
        attendanceActions(a, now).includes("arrived"),
      )?.id ?? null);
  const newIsPrimary = !hasFirstSteps && primaryId === null;
  const staffName = (id: string) => staff.find((s) => s.id === id)?.name ?? "";
  const citaHref = (a: AgendaAppointment) => `/panel/salones/${salonId}/agenda/cita/${a.id}`;

  return (
    <section className="today" aria-labelledby="hoy">
      <h2 id="hoy">{t("title", { date: longDate(today, locale) })}</h2>

      {summary.now.map((a) => (
        <article key={a.id} className="today-now" aria-label={t("nowLabel")}>
          <p className="today-kicker">{t("now", { staff: staffName(a.staffId) })}</p>
          <p className="today-time">{timeLabel(a.start, timeZone)}</p>
          <p className="today-client">{a.clientName}</p>
          <p>{t("until", { service: a.serviceName, time: timeLabel(a.end, timeZone) })}</p>
          {a.arrivedAt ? (
            <p className="attendance-badge">
              {tAttendance("arrivedAt", { time: timeLabel(a.arrivedAt, timeZone) })}
            </p>
          ) : null}
          <AttendanceButtons
            salonId={salonId}
            appointmentId={a.id}
            actions={attendanceActions(a, now)}
            back="hoy"
            primary={a.id === primaryId}
          />
          <div className="today-actions">
            <Link className="button-secondary" href={citaHref(a)}>
              {t("open")}
            </Link>
            {a.clientPhone ? (
              <a className="button-secondary" href={`tel:${a.clientPhone}`}>
                {t("call", { name: a.clientName })}
              </a>
            ) : null}
          </div>
        </article>
      ))}

      {summary.next ? (
        <article className="today-next" aria-label={t("nextLabel")}>
          <p className="today-kicker">{t("next", { staff: staffName(summary.next.staffId) })}</p>
          <p className="today-time">{timeLabel(summary.next.start, timeZone)}</p>
          <p>
            <Link href={citaHref(summary.next)}>
              <strong>{summary.next.clientName}</strong>
            </Link>{" "}
            · {summary.next.serviceName}
          </p>
          {summary.next.arrivedAt ? (
            <p className="attendance-badge">
              {tAttendance("arrivedAt", { time: timeLabel(summary.next.arrivedAt, timeZone) })}
            </p>
          ) : null}
          <AttendanceButtons
            salonId={salonId}
            appointmentId={summary.next.id}
            actions={attendanceActions(summary.next, now)}
            back="hoy"
            primary={summary.next.id === primaryId}
          />
        </article>
      ) : summary.now.length === 0 ? (
        <>
          <p className="today-empty">{t("nothingLeft")}</p>
          {nextLater ? (
            <article className="today-next" aria-label={t("nextLabel")}>
              <p className="today-kicker">
                {t("nextLater", {
                  date: longDate(
                    nextLater.start.toZonedDateTimeISO(timeZone).toPlainDate(),
                    locale,
                  ),
                  staff: staffName(nextLater.staffId),
                })}
              </p>
              <p className="today-time">{timeLabel(nextLater.start, timeZone)}</p>
              <p>
                <Link href={citaHref(nextLater)}>
                  <strong>{nextLater.clientName}</strong>
                </Link>{" "}
                · {nextLater.serviceName}
              </p>
            </article>
          ) : null}
        </>
      ) : null}

      <dl className="today-figures">
        <div>
          <dt>{t("total")}</dt>
          <dd>{summary.total}</dd>
        </div>
        <div>
          <dt>{t("pending")}</dt>
          <dd>{summary.pending}</dd>
        </div>
        <div>
          <dt>{t("online")}</dt>
          <dd>{summary.online}</dd>
        </div>
      </dl>

      <div className="today-quick">
        {canBook ? (
          <Link
            className={newIsPrimary ? "button-primary" : "button-secondary"}
            href={`/panel/salones/${salonId}/agenda/nueva`}
          >
            {t("newAppointment")}
          </Link>
        ) : null}
        <Link className="button-secondary" href={`/panel/salones/${salonId}/agenda`}>
          {t("agenda")}
        </Link>
        {summary.now.length > 0 || summary.next ? (
          <Link className="button-secondary" href={`/panel/salones/${salonId}/retraso`}>
            {t("delay")}
          </Link>
        ) : null}
      </div>
      <BusyControl salonId={salonId} timeZone={timeZone} staff={staff} busy={busy} />
    </section>
  );
}
