import { Temporal } from "@cortame/core";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { localDate, longDate, timeLabel } from "@/components/booking/format";
import { SubmitButton } from "@/components/submit-button";
import { Link } from "@/i18n/navigation";
import { cancelAgendaAppointment } from "@/server/agenda/actions";
import { isChangeable, manageableStaff } from "@/server/agenda/permissions";
import { getAgendaAppointment, getAgendaTeam } from "@/server/agenda/queries";
import { requirePanelSession } from "@/server/auth/guard";
import { getSalonAccess } from "@/server/salons/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("agenda");
  return { title: t("detailTitle") };
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Avisos tras mover o cancelar (?aviso=…), con su clave de texto. */
const NOTICES = {
  movida: { key: "notice.moved", error: false },
  cancelada: { key: "notice.cancelled", error: false },
  forbidden: { key: "errors.forbidden", error: true },
  error: { key: "notice.error", error: true },
} as const;

/**
 * Ficha de una cita de la agenda (RF-20, RF-21, RF-23): qué, con quién, cuándo, a quién
 * llamar y, si la persona puede, cambiarla de hora o cancelarla (con un paso de
 * confirmación, ?paso=cancelar, para no cancelar sin querer).
 */
export default async function AgendaAppointmentPage({
  params,
  searchParams,
}: {
  params: Promise<{ salonId: string; appointmentId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requirePanelSession();
  const { salonId, appointmentId } = await params;
  const salon = await getSalonAccess(session, salonId);
  if (!salon) notFound();
  const appointment = await getAgendaAppointment(session, salon.id, appointmentId);
  if (!appointment) notFound();

  const [t, locale, team, raw] = await Promise.all([
    getTranslations("agenda"),
    getLocale(),
    getAgendaTeam(session, salon.id),
    searchParams,
  ]);
  const changeable =
    isChangeable(
      appointment.status,
      appointment.end.epochMilliseconds,
      Temporal.Now.instant().epochMilliseconds,
    ) && manageableStaff(salon.role, team).some((s) => s.id === appointment.staffId);
  const confirmCancel = changeable && first(raw.paso) === "cancelar";
  const avisoKey = first(raw.aviso);
  const notice = avisoKey && avisoKey in NOTICES ? NOTICES[avisoKey as keyof typeof NOTICES] : null;
  const detail = `/panel/salones/${salon.id}/agenda/cita/${appointment.id}`;
  const date = localDate(appointment.start, salon.timeZone);
  const back = {
    pathname: `/panel/salones/${salon.id}/agenda`,
    query: { dia: date.toString(), profesional: appointment.staffId },
  };

  return (
    <div className="agenda">
      <p className="breadcrumb">
        <Link href={back}>{t("back")}</Link>
      </p>
      {notice ? (
        <p className={notice.error ? "error" : "notice"} role={notice.error ? "alert" : "status"}>
          {t(notice.key)}
        </p>
      ) : null}
      <h1>{confirmCancel ? t("cancelTitle") : appointment.clientName}</h1>
      <dl className="booking-summary">
        <div>
          <dt>{t("summaryService")}</dt>
          <dd>{appointment.serviceName}</dd>
        </div>
        <div>
          <dt>{t("summaryStaff")}</dt>
          <dd>{appointment.staffName}</dd>
        </div>
        <div>
          <dt>{t("summaryTime")}</dt>
          <dd>
            {longDate(date, locale)},{" "}
            <span className="numeric">
              {timeLabel(appointment.start, salon.timeZone)}–
              {timeLabel(appointment.end, salon.timeZone)}
            </span>
          </dd>
        </div>
        <div>
          <dt>{t("summaryStatus")}</dt>
          <dd>{t(`status.${appointment.status}`)}</dd>
        </div>
        <div>
          <dt>{t("summarySource")}</dt>
          <dd>{t(`source.${appointment.source}`)}</dd>
        </div>
        {appointment.clientEmail ? (
          <div>
            <dt>{t("summaryEmail")}</dt>
            <dd>{appointment.clientEmail}</dd>
          </div>
        ) : null}
      </dl>
      {confirmCancel ? (
        <>
          <p>{t("cancelHint")}</p>
          <div className="manage-actions">
            <form action={cancelAgendaAppointment}>
              <input type="hidden" name="salonId" value={salon.id} />
              <input type="hidden" name="appointmentId" value={appointment.id} />
              <SubmitButton label={t("cancelSubmit")} pendingLabel={t("cancelling")} />
            </form>
            <Link className="button-secondary" href={detail}>
              {t("keep")}
            </Link>
          </div>
        </>
      ) : (
        <>
          <p>
            <a className="button-primary" href={`tel:${appointment.clientPhone}`}>
              {t("call", { name: appointment.clientName })}
            </a>
          </p>
          <p className="hint" dir="ltr">
            {appointment.clientPhone}
          </p>
          {changeable ? (
            <div className="manage-actions">
              <Link className="button-secondary" href={`${detail}/mover`}>
                {t("move")}
              </Link>
              <Link
                className="button-secondary"
                href={{ pathname: detail, query: { paso: "cancelar" } }}
              >
                {t("cancel")}
              </Link>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
