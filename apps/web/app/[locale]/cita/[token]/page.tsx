import { formatPhone } from "@cortame/core";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { localDate, longDate, timeLabel } from "@/components/booking/format";
import { ClearNewAppointment } from "@/components/clear-new-appointment";
import { CopyLink } from "@/components/copy-link";
import { SubmitButton } from "@/components/submit-button";
import { Link } from "@/i18n/navigation";
import { cancelAppointment, confirmAttendance } from "@/server/manage/actions";
import {
  NEW_APPOINTMENT_COOKIE,
  parseNewAppointmentFlag,
} from "@/server/manage/new-appointment-flag";
import { managePath } from "@/server/manage/paths";
import { getManagedAppointment, type ManagedAppointment } from "@/server/manage/queries";
import { NumericText } from "@/components/numeric-text";

type Params = Promise<{ token: string }>;
type Search = Promise<Record<string, string | string[] | undefined>>;

const NOTICES = ["cambiada", "cancelada", "tarde", "ocupado", "error"] as const;
type Notice = (typeof NOTICES)[number];

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function isNotice(value: string | undefined): value is Notice {
  return NOTICES.some((n) => n === value);
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { token } = await params;
  const appointment = await getManagedAppointment(token);
  const t = await getTranslations("manage");
  // El enlace es privado: que ningún buscador lo guarde.
  return {
    title: appointment ? t("metaTitle", { salon: appointment.salon.name }) : t("title"),
    robots: { index: false, follow: false },
  };
}

/**
 * Página del enlace de gestión (RF-35). Hace de confirmación justo después de reservar
 * (cookie de un solo uso) y de sitio para cambiar o cancelar después. Sin cuenta: el enlace es la llave.
 */
export default async function ManageAppointmentPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Search;
}) {
  const { token } = await params;
  const appointment = await getManagedAppointment(token);
  if (!appointment) notFound();

  const raw = await searchParams;
  // «Cita recién reservada»: llega por una cookie de un solo uso (ADR 0044),
  // no por la dirección, que no debe revelar si hubo email.
  const flag = parseNewAppointmentFlag((await cookies()).get(NEW_APPOINTMENT_COOKIE)?.value);
  const isNew = flag !== null;
  // Quien reservó sin email no recibe nada: el enlace de esta página es su única llave.
  const noEmail = flag === "sin-email";
  const aviso = first(raw.aviso);
  const notice = isNotice(aviso) ? aviso : undefined;
  const confirmCancel = first(raw.paso) === "cancelar" && appointment.state === "active";
  // Quien acaba de reservar ya ha dicho que va: «Confirmo que voy» es para quien vuelve
  // al enlace (por ejemplo, desde el recordatorio del salón).
  const canConfirm =
    (appointment.state === "active" || appointment.state === "locked") &&
    !isNew &&
    !appointment.confirmed;

  const locale = await getLocale();
  const t = await getTranslations("manage");
  const tb = await getTranslations("booking");

  const title =
    appointment.state === "cancelled"
      ? t("cancelledTitle")
      : appointment.state === "past"
        ? t("pastTitle")
        : confirmCancel
          ? t("cancelTitle")
          : isNew
            ? tb("doneTitle")
            : t("title");

  return (
    <div className="booking">
      {isNew ? (
        <ClearNewAppointment name={NEW_APPOINTMENT_COOKIE} path={managePath(locale, token)} />
      ) : null}
      <div className="booking-salon">
        <p className="booking-salon-name">{appointment.salon.name}</p>
        {appointment.salon.address ? (
          <p className="hint">
            <NumericText text={appointment.salon.address} />
          </p>
        ) : null}
      </div>

      {notice === "cambiada" || notice === "cancelada" ? (
        <p className="notice" role="status">
          {t(`notice.${notice}`)}
        </p>
      ) : notice ? (
        <p className="error" role="alert">
          {t(`notice.${notice}`)}
        </p>
      ) : null}

      <section
        className={isNew && appointment.state === "active" ? "booking-done" : undefined}
        aria-labelledby="cita"
      >
        {isNew && appointment.state === "active" ? (
          // La hora elegida, grande. Decorativa: el texto de abajo ya la dice.
          <p className="hour hour-chosen hour-big" aria-hidden="true">
            {timeLabel(appointment.startsAt, appointment.salon.timeZone)}
          </p>
        ) : null}
        <h1 id="cita">{title}</h1>
        <Details appointment={appointment} />
        {appointment.state === "cancelled" ? <p>{t("cancelledText")}</p> : null}
        {appointment.confirmed &&
        (appointment.state === "active" || appointment.state === "locked") ? (
          <p data-testid="confirmed" role="status">
            {t("confirmed")}
          </p>
        ) : null}
        {isNew && appointment.state === "active" ? (
          <p className="hint" data-testid="keep-link">
            {noEmail ? t("keepLinkNoEmail") : t("keepLink")}
          </p>
        ) : null}
        {noEmail && appointment.state === "active" ? (
          <p>
            <CopyLink
              url={managePath(locale, token)}
              label={t("copyLink")}
              copiedLabel={t("copied")}
            />
          </p>
        ) : null}
      </section>

      {appointment.isCombo && appointment.state === "active" && !confirmCancel ? (
        <p className="hint" data-testid="combo-hint">
          {t("comboHint")}
        </p>
      ) : null}

      {confirmCancel ? (
        <div className="manage-actions">
          <form action={cancelAppointment}>
            <input type="hidden" name="token" value={token} />
            <SubmitButton label={t("cancelConfirm")} pendingLabel={t("cancelling")} />
          </form>
          <Link className="button-secondary" href={`/cita/${token}`}>
            {t("cancelKeep")}
          </Link>
        </div>
      ) : appointment.state === "active" ? (
        <div className="manage-actions">
          {canConfirm ? (
            <form action={confirmAttendance}>
              <input type="hidden" name="token" value={token} />
              <SubmitButton label={t("confirm")} pendingLabel={t("confirming")} />
            </form>
          ) : null}
          {appointment.isCombo ? null : (
            <Link
              className={canConfirm ? "button-secondary" : "button-primary"}
              href={`/cita/${token}/cambiar`}
            >
              {t("change")}
            </Link>
          )}
          <Link
            className={appointment.isCombo && !canConfirm ? "button-primary" : "button-secondary"}
            href={`/cita/${token}?paso=cancelar`}
          >
            {t("cancel")}
          </Link>
        </div>
      ) : appointment.state === "locked" ? (
        <>
          <p>{t("lockedHint", { hours: Math.ceil(appointment.salon.noticeMinutes / 60) })}</p>
          {canConfirm ? (
            <form action={confirmAttendance}>
              <input type="hidden" name="token" value={token} />
              <SubmitButton label={t("confirm")} pendingLabel={t("confirming")} />
            </form>
          ) : null}
        </>
      ) : (
        <div className="manage-actions">
          {appointment.repeat ? (
            <Link
              className="button-primary"
              href={{ pathname: `/s/${appointment.salon.slug}`, query: appointment.repeat }}
            >
              {t("repeat")}
            </Link>
          ) : null}
          <Link
            className={appointment.repeat ? "button-secondary" : "button-primary"}
            href={`/s/${appointment.salon.slug}`}
          >
            {tb("doneAgain")}
          </Link>
        </div>
      )}

      {appointment.state === "active" || appointment.state === "locked" ? (
        <p>
          <a
            className="button-secondary"
            href={`/api/cita/${token}/calendario?lang=${locale}`}
            download="cita.ics"
          >
            {t("addToCalendar")}
          </a>
        </p>
      ) : null}

      {appointment.salon.phone && appointment.state !== "cancelled" ? (
        <p>
          <a href={`tel:${appointment.salon.phone}`}>
            {tb.rich("callSalon", {
              phone: formatPhone(appointment.salon.phone),
              num: (chunks) => <span className="numeric-inline">{chunks}</span>,
            })}
          </a>
        </p>
      ) : null}
    </div>
  );
}

async function Details({ appointment }: { appointment: ManagedAppointment }) {
  const tb = await getTranslations("booking");
  const t = await getTranslations("manage");
  const locale = await getLocale();
  const { timeZone } = appointment.salon;
  const values = {
    date: longDate(localDate(appointment.startsAt, timeZone), locale),
    time: timeLabel(appointment.startsAt, timeZone),
  };
  return (
    <>
      <p className="done-service">{appointment.serviceName}</p>
      <p>
        {appointment.state === "active" || appointment.state === "locked"
          ? appointment.staffName
            ? tb("doneText", { ...values, staff: appointment.staffName })
            : tb("doneTextAny", values)
          : appointment.staffName
            ? t("when", { ...values, staff: appointment.staffName })
            : t("whenAny", values)}
      </p>
    </>
  );
}
