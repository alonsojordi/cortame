import { Temporal } from "@cortame/core";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { localDate, longDate, timeLabel } from "@/components/booking/format";
import { CopyLink } from "@/components/copy-link";
import { Link } from "@/i18n/navigation";
import { listUpcomingAppointments, getSalonSlug } from "@/server/appointments/queries";
import { requirePanelSession } from "@/server/auth/guard";
import { bookingPath } from "@/server/booking/paths";
import { serverEnv } from "@/server/env";
import { getSalonAccess } from "@/server/salons/queries";

/** Próximas citas (RF-31): para ver que la reserva ha llegado. */
export default async function AppointmentsPage({
  params,
}: {
  params: Promise<{ salonId: string }>;
}) {
  const session = await requirePanelSession();
  const { salonId } = await params;
  const salon = await getSalonAccess(session, salonId);
  if (!salon) notFound();

  const [t, locale, appointments, slug] = await Promise.all([
    getTranslations("appointments"),
    getLocale(),
    listUpcomingAppointments(session, salon.id),
    getSalonSlug(session, salon.id),
  ]);
  const publicUrl = slug
    ? new URL(bookingPath(salon.defaultLocale, slug), serverEnv().SITE_URL).toString()
    : null;

  // Agrupadas por día del calendario del salón.
  const days = new Map<string, typeof appointments>();
  for (const appointment of appointments) {
    const key = localDate(appointment.startsAt, salon.timeZone).toString();
    days.set(key, [...(days.get(key) ?? []), appointment]);
  }

  return (
    <>
      <p className="breadcrumb">
        <Link href={`/panel/salones/${salon.id}`}>{t("back")}</Link>
      </p>
      <h1>{t("title")}</h1>
      {publicUrl ? (
        <section className="share" aria-labelledby="enlace">
          <h2 id="enlace">{t("link")}</h2>
          <p className="hint">{t("linkHint")}</p>
          <p className="share-url">
            <a href={publicUrl}>{publicUrl}</a>
          </p>
          <div className="share-actions">
            <CopyLink url={publicUrl} label={t("copy")} copiedLabel={t("copied")} />
          </div>
        </section>
      ) : null}
      {appointments.length === 0 ? (
        <p>{t("empty")}</p>
      ) : (
        [...days.entries()].map(([day, list]) => (
          <section key={day} className="appointment-day" aria-labelledby={`dia-${day}`}>
            <h2 id={`dia-${day}`}>{longDate(Temporal.PlainDate.from(day), locale)}</h2>
            <ul className="appointment-list">
              {list.map((a) => (
                <li key={a.id} className="appointment">
                  <span className="appointment-time">{timeLabel(a.startsAt, salon.timeZone)}</span>
                  <span className="appointment-body">
                    <span className="appointment-service">{a.serviceName}</span>
                    {a.staffName ? <span>{t("with", { staff: a.staffName })}</span> : null}
                    <span>
                      {a.clientName}
                      {a.clientPhone ? (
                        <>
                          {" "}
                          ·{" "}
                          <a href={`tel:${a.clientPhone}`}>
                            <span className="visually-hidden">
                              {t("call", { name: a.clientName })}:{" "}
                            </span>
                            {a.clientPhone}
                          </a>
                        </>
                      ) : null}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </>
  );
}
