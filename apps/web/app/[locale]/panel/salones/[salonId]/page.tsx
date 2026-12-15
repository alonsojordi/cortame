import { Temporal } from "@cortame/core";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { RemindersPanel } from "@/components/agenda/reminders-panel";
import { TodayPanel } from "@/components/agenda/today-panel";
import { localDate } from "@/components/booking/format";
import { CopyLink } from "@/components/copy-link";
import { InfoTip } from "@/components/info-tip";
import { InstallPrompt } from "@/components/push/install-prompt";
import { FirstSteps } from "@/components/salon/first-steps";
import { Link } from "@/i18n/navigation";
import { SubmitButton } from "@/components/submit-button";
import { manageableStaff } from "@/server/agenda/permissions";
import { getBusyNow } from "@/server/agenda/busy-queries";
import { getAgendaDay, getNextAppointment } from "@/server/agenda/queries";
import { tomorrowReminders } from "@/server/agenda/reminders";
import { todaySummary } from "@/server/agenda/today";
import { getSalonSlug } from "@/server/appointments/queries";
import { requirePanelSession } from "@/server/auth/guard";
import { bookingPath } from "@/server/booking/paths";
import { setSalonListed } from "@/server/directory/actions";
import { isDemoSalon } from "@/server/demo/queries";
import { getSalonListed } from "@/server/directory/queries";
import { serverEnv } from "@/server/env";
import { getAcceptedAgreement } from "@/server/legal/queries";
import { getSalonAccess } from "@/server/salons/queries";
import { getSetupProgress, showSetup } from "@/server/salons/setup";
import { markShared } from "@/server/salons/setup-actions";
import type { Metadata } from "next";

// Esta página comparte segmento con el layout del salón, así que su plantilla de título no le
// llega: se escribe completo («Inicio · Salón · Cortame»).
export async function generateMetadata({
  params,
}: {
  params: Promise<{ salonId: string }>;
}): Promise<Metadata> {
  const [t, session, { salonId }] = await Promise.all([
    getTranslations("pageTitles"),
    requirePanelSession(),
    params,
  ]);
  const salon = await getSalonAccess(session, salonId);
  return { title: salon ? `${t("home")} · ${salon.name} · Cortame` : t("home") };
}

/** Inicio del salón: lo de hoy, la página de reservas y el buscador. El resto, en el menú. */
const LISTED_NOTICES = {
  visible: "listedSavedOn",
  oculto: "listedSavedOff",
} as const;

/** Avisos tras marcar la asistencia desde "Hoy" (RF-26). */
const ATTENDANCE_NOTICES = {
  llegada: { key: "notice.llegada", error: false },
  noVino: { key: "notice.noVino", error: false },
  deshecho: { key: "notice.deshecho", error: false },
  forbidden: { key: "notice.forbidden", error: true },
  error: { key: "notice.error", error: true },
  busySaved: { key: "notice.busySaved", error: false },
  busyCleared: { key: "notice.busyCleared", error: false },
  busyInvalid: { key: "notice.busyInvalid", error: true },
  reminderForbidden: { key: "notice.reminderForbidden", error: true },
  reminderError: { key: "notice.reminderError", error: true },
} as const;

export default async function SalonHomePage({
  params,
  searchParams,
}: {
  params: Promise<{ salonId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requirePanelSession();
  const { salonId } = await params;
  // Sin membership, 404: no se revela si el salón existe.
  const salon = await getSalonAccess(session, salonId);
  if (!salon) notFound();
  const isOwner = salon.role === "owner";
  const [
    t,
    tCommon,
    tAppointments,
    tAttendance,
    tAgreement,
    agreement,
    slug,
    listedByOwner,
    demoSalon,
    query,
    day,
    setup,
    busy,
    tomorrowDay,
  ] = await Promise.all([
    getTranslations("salonHome"),
    getTranslations("common"),
    getTranslations("appointments"),
    getTranslations("attendance"),
    getTranslations("agreement"),
    isOwner ? getAcceptedAgreement(session, salon.id) : null,
    getSalonSlug(session, salon.id),
    getSalonListed(session, salon.id),
    isDemoSalon(salon.id),
    searchParams,
    getAgendaDay(session, salon, localDate(Temporal.Now.instant(), salon.timeZone)),
    isOwner ? getSetupProgress(session, salon.id) : null,
    getBusyNow(session, salon.id, Temporal.Now.instant()),
    getAgendaDay(
      session,
      salon,
      localDate(Temporal.Now.instant(), salon.timeZone).add({ days: 1 }),
    ),
  ]);
  // En la web de prueba, el listado público muestra siempre los salones demo (ADR 0012):
  // el panel dice lo mismo y no ofrece un interruptor que no cambiaría nada.
  const listed = listedByOwner || demoSalon;
  const showFirstSteps = showSetup(setup);
  // Hoy (propuesta C2): el propietario y recepción ven todo el salón; cada profesional, lo suyo.
  const todayStaff = manageableStaff(salon.role, day.staff);
  // Si hoy no queda nada, el inicio enseña la próxima cita de otro día.
  const nowInstant = Temporal.Now.instant();
  const todayLeft = todaySummary(day.appointments, todayStaff, nowInstant);
  const nextLater =
    todayStaff.length > 0 && todayLeft.now.length === 0 && !todayLeft.next
      ? await getNextAppointment(
          session,
          salon.id,
          todayStaff.map((s) => s.id),
          nowInstant,
        )
      : null;
  const listedNotice =
    query.buscador === "visible" || query.buscador === "oculto"
      ? LISTED_NOTICES[query.buscador]
      : null;
  const aviso = Array.isArray(query.aviso) ? query.aviso[0] : query.aviso;
  const attendanceNotice =
    aviso && aviso in ATTENDANCE_NOTICES
      ? ATTENDANCE_NOTICES[aviso as keyof typeof ATTENDANCE_NOTICES]
      : null;
  const publicUrl = slug
    ? new URL(bookingPath(salon.defaultLocale, slug), serverEnv().SITE_URL).toString()
    : null;

  return (
    <>
      {listedNotice ? (
        <p className="notice" role="status">
          {t(listedNotice)}
        </p>
      ) : null}
      {attendanceNotice ? (
        <p
          className={attendanceNotice.error ? "notice error" : "notice"}
          role={attendanceNotice.error ? "alert" : "status"}
        >
          {tAttendance(attendanceNotice.key)}
        </p>
      ) : null}
      {query.buscador === "error" ? (
        <p className="notice error" role="alert">
          {t("listedError")}
        </p>
      ) : null}
      <h1>{salon.name}</h1>
      {/* Salones creados antes del contrato de encargo (RNF-52, ADR 0018). */}
      {isOwner && !agreement ? (
        <p className="notice">
          {tAgreement("pending")}{" "}
          <Link href={`/panel/salones/${salon.id}/contrato`}>{tAgreement("read")}</Link>
        </p>
      ) : null}
      {setup && showFirstSteps ? (
        <FirstSteps salonId={salon.id} progress={setup} primary={todayStaff.length === 0} />
      ) : null}
      {todayStaff.length > 0 ? (
        <TodayPanel
          salonId={salon.id}
          timeZone={salon.timeZone}
          staff={todayStaff}
          appointments={day.appointments}
          canBook
          nextLater={nextLater}
          busy={busy}
        />
      ) : null}
      <RemindersPanel
        salonId={salon.id}
        timeZone={salon.timeZone}
        rows={tomorrowReminders(
          tomorrowDay.appointments,
          manageableStaff(salon.role, tomorrowDay.staff),
          tomorrowDay.date,
          salon.timeZone,
        )}
      />
      <InstallPrompt />
      {publicUrl ? (
        <section className="share" aria-labelledby="enlace">
          <InfoTip label={tCommon("moreInfo")} text={tAppointments("linkHint")}>
            <h2 id="enlace">{tAppointments("link")}</h2>
          </InfoTip>
          <div className="share-actions">
            <a className="button-secondary" href={publicUrl}>
              {t("openPage")}
            </a>
            <CopyLink
              url={publicUrl}
              label={tAppointments("copy")}
              copiedLabel={tAppointments("copied")}
              onCopy={isOwner ? markShared.bind(null, salon.id) : undefined}
            />
          </div>
        </section>
      ) : null}
      {/* RF-3D, ADR 0013: cada salón decide si sale en el buscador. Apagado por defecto. */}
      <section className="stack" aria-labelledby="buscador">
        {isOwner ? (
          <InfoTip label={tCommon("moreInfo")} text={t("listedHint")}>
            <h2 id="buscador">{t("listedTitle")}</h2>
          </InfoTip>
        ) : (
          <h2 id="buscador">{t("listedTitle")}</h2>
        )}
        <p>{listed ? t("listedOn") : t("listedOff")}</p>
        {isOwner && !demoSalon ? (
          <form action={setSalonListed} className="stack">
            <input type="hidden" name="salonId" value={salon.id} />
            <input type="hidden" name="listed" value={listed ? "false" : "true"} />
            <SubmitButton
              label={listed ? t("listedHide") : t("listedShow")}
              pendingLabel={t("listedSaving")}
              className="button-secondary"
            />
          </form>
        ) : null}
      </section>
      {isOwner ? (
        <p>
          <Link className="link-block" href={`/panel/salones/${salon.id}/contrato`}>
            {tAgreement("link")}
          </Link>
        </p>
      ) : null}
    </>
  );
}
