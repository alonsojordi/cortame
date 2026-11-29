import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { localDate, longDate, timeLabel } from "@/components/booking/format";
import { Link } from "@/i18n/navigation";
import { getAgendaAppointment } from "@/server/agenda/queries";
import { requirePanelSession } from "@/server/auth/guard";
import { getSalonAccess } from "@/server/salons/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("agenda");
  return { title: t("detailTitle") };
}

/** Ficha de una cita de la agenda (RF-20, RF-23): qué, con quién, cuándo y a quién llamar. */
export default async function AgendaAppointmentPage({
  params,
}: {
  params: Promise<{ salonId: string; appointmentId: string }>;
}) {
  const session = await requirePanelSession();
  const { salonId, appointmentId } = await params;
  const salon = await getSalonAccess(session, salonId);
  if (!salon) notFound();
  const appointment = await getAgendaAppointment(session, salon.id, appointmentId);
  if (!appointment) notFound();

  const [t, locale] = await Promise.all([getTranslations("agenda"), getLocale()]);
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
      <h1>{appointment.clientName}</h1>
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
      <p>
        <a className="button-primary" href={`tel:${appointment.clientPhone}`}>
          {t("call", { name: appointment.clientName })}
        </a>
      </p>
      <p className="hint" dir="ltr">
        {appointment.clientPhone}
      </p>
    </div>
  );
}
