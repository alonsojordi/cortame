import { bookingStepSchema, Temporal } from "@cortame/core";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { localDate, longDate, timeLabel } from "@/components/booking/format";
import { dayWindow } from "@/components/booking/day-window";
import { TimePicker } from "@/components/booking/time-picker";
import { SubmitButton } from "@/components/submit-button";
import { Link } from "@/i18n/navigation";
import { getAvailability, getBookingSalon } from "@/server/booking/queries";
import { rescheduleAppointment } from "@/server/manage/actions";
import { managePath } from "@/server/manage/paths";
import { getManagedAppointment } from "@/server/manage/queries";

type Params = Promise<{ token: string }>;
type Search = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("manage");
  return { title: t("changeTitle"), robots: { index: false, follow: false } };
}

/**
 * Cambiar de día u hora desde el enlace (RF-35). Mismo servicio y mismo profesional: el
 * cliente solo elige otra hora libre, igual que al reservar, y confirma con un botón.
 */
export default async function ChangeAppointmentPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Search;
}) {
  const { token } = await params;
  const appointment = await getManagedAppointment(token);
  if (!appointment) notFound();
  const locale = await getLocale();
  if (appointment.state !== "active" || appointment.isCombo) redirect(managePath(locale, token));

  const t = await getTranslations("manage");
  const tb = await getTranslations("booking");
  const raw = await searchParams;
  const step = bookingStepSchema.parse({ dia: first(raw.dia), hora: first(raw.hora) });
  const taken = first(raw.aviso) === "ocupado";

  const salon = await getBookingSalon(appointment.salon.slug);
  const service = salon?.services.find((s) => s.id === appointment.serviceId);
  const back = (
    <p>
      <Link className="link-block" href={`/cita/${token}`}>
        {t("backToAppointment")}
      </Link>
    </p>
  );

  if (!salon || !service) {
    return (
      <div className="booking">
        <h1>{t("changeTitle")}</h1>
        <p>{t("serviceGone")}</p>
        {back}
      </div>
    );
  }

  const now = Temporal.Now.instant();
  const today = localDate(now, salon.timeZone);
  const window = dayWindow(today, step.dia, salon.maxDaysAhead);
  const days = await getAvailability(
    salon,
    service,
    appointment.staffId,
    window.start,
    window.end,
    { now, ignoreAppointmentId: appointment.id },
  );
  const chosen = step.hora ? Temporal.Instant.from(step.hora) : undefined;
  const chosenFree =
    chosen &&
    days.some((d) => d.slots.some((s) => s.start.epochNanoseconds === chosen.epochNanoseconds));
  const when = (instant: Temporal.Instant) =>
    `${longDate(localDate(instant, salon.timeZone), locale)}, ${timeLabel(instant, salon.timeZone)}`;

  const summary = (
    <dl className="booking-summary">
      <div>
        <dt>{tb("summaryService")}</dt>
        <dd>{appointment.serviceName}</dd>
      </div>
      {appointment.staffName ? (
        <div>
          <dt>{tb("summaryStaff")}</dt>
          <dd>{appointment.staffName}</dd>
        </div>
      ) : null}
      <div>
        <dt>{t("before")}</dt>
        <dd className="numeric">{when(appointment.startsAt)}</dd>
      </div>
      {chosen && chosenFree ? (
        <div>
          <dt>{t("after")}</dt>
          <dd className="numeric">{when(chosen)}</dd>
        </div>
      ) : null}
    </dl>
  );

  if (chosen && chosenFree) {
    return (
      <div className="booking">
        <h1>{t("changeConfirmTitle")}</h1>
        {summary}
        <div className="manage-actions">
          <form action={rescheduleAppointment}>
            <input type="hidden" name="token" value={token} />
            <input type="hidden" name="startsAt" value={chosen.toString()} />
            <SubmitButton
              label={t("changeSubmit", { time: timeLabel(chosen, salon.timeZone) })}
              pendingLabel={t("changing")}
            />
          </form>
          <Link
            className="button-secondary"
            href={{
              pathname: `/cita/${token}/cambiar`,
              query: { dia: localDate(chosen, salon.timeZone).toString() },
            }}
          >
            {tb("change")}
          </Link>
        </div>
        {back}
      </div>
    );
  }

  return (
    <div className="booking">
      <h1>{t("changeTitle")}</h1>
      {summary}
      {taken || chosen ? (
        <p className="error" role="alert">
          {taken ? t("notice.ocupado") : tb("errors.slotGone")}
        </p>
      ) : null}
      <TimePicker
        timeZone={salon.timeZone}
        salonHours={salon.salonHours}
        days={days}
        day={step.dia}
        today={today}
        more={window}
        notBefore={now.add({ minutes: salon.minNoticeMinutes })}
        hrefFor={({ dia, hora }) => {
          const query: Record<string, string> = { dia };
          if (hora) query.hora = hora;
          return { pathname: `/cita/${token}/cambiar`, query };
        }}
      />
      {back}
    </div>
  );
}
