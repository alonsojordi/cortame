import { bookingStepSchema, DEFAULT_MAX_DAYS_AHEAD, Temporal } from "@cortame/core";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { localDate, longDate, timeLabel } from "@/components/booking/format";
import { DAYS_SHOWN, TimePicker } from "@/components/booking/time-picker";
import { SubmitButton } from "@/components/submit-button";
import { Link, redirect } from "@/i18n/navigation";
import { moveAppointment } from "@/server/agenda/actions";
import { isChangeable, manageableStaff } from "@/server/agenda/permissions";
import { getAgendaAppointment, getAgendaTeam } from "@/server/agenda/queries";
import { requirePanelSession } from "@/server/auth/guard";
import { getAgendaBookingSalon, getAvailability, staffForService } from "@/server/booking/queries";
import { getSalonAccess } from "@/server/salons/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("agenda");
  return { title: t("moveTitle") };
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

const NOTICES = ["ocupado", "forbidden", "error"] as const;

/**
 * Mover una cita desde la agenda (RF-21): otra hora y, si se quiere, otro profesional que
 * haga el servicio. Los huecos salen del mismo motor que la reserva; la cita que se mueve
 * no cuenta como ocupada. Postgres vuelve a comprobar el permiso y el solape (RF-22).
 */
export default async function MoveAppointmentPage({
  params,
  searchParams,
}: {
  params: Promise<{ salonId: string; appointmentId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requirePanelSession();
  const { salonId, appointmentId } = await params;
  const access = await getSalonAccess(session, salonId);
  if (!access) notFound();
  const appointment = await getAgendaAppointment(session, access.id, appointmentId);
  if (!appointment) notFound();
  const locale = await getLocale();
  const detail = `/panel/salones/${access.id}/agenda/cita/${appointment.id}`;
  const now = Temporal.Now.instant();
  const [t, team, salon] = await Promise.all([
    getTranslations("agenda"),
    getAgendaTeam(session, access.id),
    getAgendaBookingSalon(access.id),
  ]);
  const allowed = new Set(manageableStaff(access.role, team).map((s) => s.id));
  if (
    !isChangeable(appointment.status, appointment.end.epochMilliseconds, now.epochMilliseconds) ||
    !allowed.has(appointment.staffId) ||
    appointment.isCombo
  ) {
    return redirect({ href: detail, locale });
  }

  const raw = await searchParams;
  const step = bookingStepSchema.parse({
    profesional: first(raw.profesional),
    dia: first(raw.dia),
    hora: first(raw.hora),
  });
  const aviso = NOTICES.find((n) => n === first(raw.aviso));
  const service = salon?.services.find((s) => s.id === appointment.serviceId);
  const back = (
    <p className="breadcrumb">
      <Link href={detail}>{t("keep")}</Link>
    </p>
  );
  if (!salon || !service) {
    return (
      <div className="booking">
        {back}
        <h1>{t("moveTitle")}</h1>
        <p>{t("errors.generic")}</p>
      </div>
    );
  }

  const staffOptions = staffForService(salon, service).filter((s) => allowed.has(s.id));
  const staff =
    staffOptions.find((s) => s.id === step.profesional) ??
    staffOptions.find((s) => s.id === appointment.staffId);
  if (!staff) {
    return (
      <div className="booking">
        {back}
        <h1>{t("moveTitle")}</h1>
        <p>{t("errors.generic")}</p>
      </div>
    );
  }

  const today = localDate(now, salon.timeZone);
  const days = await getAvailability(
    salon,
    service,
    staff.id,
    today,
    today.add({ days: DAYS_SHOWN - 1 }),
    {
      now,
      minLeadMinutes: 0,
      maxDaysAhead: DEFAULT_MAX_DAYS_AHEAD,
      ignoreAppointmentId: appointment.id,
    },
  );
  const chosen = step.hora ? Temporal.Instant.from(step.hora) : undefined;
  const chosenFree =
    chosen &&
    days.some((d) => d.slots.some((s) => s.start.epochNanoseconds === chosen.epochNanoseconds));
  const when = (instant: Temporal.Instant) =>
    `${longDate(localDate(instant, salon.timeZone), locale)}, ${timeLabel(instant, salon.timeZone)}`;
  const href = (query: Record<string, string>) => ({
    pathname: `${detail}/mover`,
    query: { profesional: staff.id, ...query },
  });

  const summary = (
    <dl className="booking-summary">
      <div>
        <dt>{t("summaryService")}</dt>
        <dd>
          {appointment.serviceName}, {appointment.clientName}
        </dd>
      </div>
      <div>
        <dt>{t("before")}</dt>
        <dd className="numeric">
          {when(appointment.start)} · {appointment.staffName}
        </dd>
      </div>
      {chosen && chosenFree ? (
        <div>
          <dt>{t("after")}</dt>
          <dd className="numeric">
            {when(chosen)} · {staff.name}
          </dd>
        </div>
      ) : null}
    </dl>
  );

  if (chosen && chosenFree) {
    return (
      <div className="booking">
        {back}
        <h1>{t("moveConfirmTitle")}</h1>
        {summary}
        <div className="manage-actions">
          <form action={moveAppointment}>
            <input type="hidden" name="salonId" value={salon.id} />
            <input type="hidden" name="appointmentId" value={appointment.id} />
            <input type="hidden" name="staffId" value={staff.id} />
            <input type="hidden" name="startsAt" value={chosen.toString()} />
            <SubmitButton
              label={t("moveSubmit", { time: timeLabel(chosen, salon.timeZone) })}
              pendingLabel={t("moving")}
            />
          </form>
          <Link
            className="button-secondary"
            href={href({ dia: localDate(chosen, salon.timeZone).toString() })}
          >
            {t("changeChoice")}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="booking">
      {back}
      <h1>{t("moveTitle")}</h1>
      {summary}
      {aviso || chosen ? (
        <p className="error" role="alert">
          {aviso === "forbidden"
            ? t("errors.forbidden")
            : aviso === "error"
              ? t("errors.generic")
              : t("errors.taken")}
        </p>
      ) : null}
      {staffOptions.length > 1 ? (
        <nav aria-label={t("chooseStaff")}>
          <h2>{t("chooseStaff")}</h2>
          <ul className="chips">
            {staffOptions.map((member) => (
              <li key={member.id}>
                <Link
                  className="chip"
                  aria-current={member.id === staff.id ? "true" : undefined}
                  href={{
                    pathname: `${detail}/mover`,
                    query: { profesional: member.id, ...(step.dia ? { dia: step.dia } : {}) },
                  }}
                >
                  {member.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
      <h2>{t("chooseTime")}</h2>
      <TimePicker
        timeZone={salon.timeZone}
        salonHours={salon.staffHours.get(staff.id) ?? salon.salonHours}
        days={days}
        day={step.dia ?? localDate(appointment.start, salon.timeZone).toString()}
        hrefFor={({ dia, hora }) => href(hora ? { dia, hora } : { dia })}
      />
    </div>
  );
}
