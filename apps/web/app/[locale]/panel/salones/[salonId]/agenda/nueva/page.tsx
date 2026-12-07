import { bookingStepSchema, DEFAULT_MAX_DAYS_AHEAD, Temporal } from "@cortame/core";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { ManualAppointmentForm } from "@/components/agenda/manual-form";
import { localDate, longDate, timeLabel } from "@/components/booking/format";
import { DAYS_SHOWN, TimePicker } from "@/components/booking/time-picker";
import { Link } from "@/i18n/navigation";
import { manageableStaff } from "@/server/agenda/permissions";
import { getAgendaTeam } from "@/server/agenda/queries";
import { requirePanelSession } from "@/server/auth/guard";
import { getAgendaBookingSalon, getAvailability, staffForService } from "@/server/booking/queries";
import { getSalonAccess } from "@/server/salons/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("agenda");
  return { title: t("newTitle") };
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Apuntar una cita desde la agenda (RF-21, RF-28): por teléfono o en el mostrador. Los
 * mismos pasos que la reserva online (servicio, profesional, hora y datos) y el mismo
 * motor de huecos, pero sin antelación mínima y con los servicios que no se reservan online.
 */
export default async function NewAppointmentPage({
  params,
  searchParams,
}: {
  params: Promise<{ salonId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requirePanelSession();
  const { salonId } = await params;
  const access = await getSalonAccess(session, salonId);
  if (!access) notFound();
  const [t, locale, team, salon] = await Promise.all([
    getTranslations("agenda"),
    getLocale(),
    getAgendaTeam(session, access.id),
    getAgendaBookingSalon(access.id),
  ]);
  if (!salon) notFound();

  const raw = await searchParams;
  const step = bookingStepSchema.parse({
    servicio: first(raw.servicio),
    profesional: first(raw.profesional),
    dia: first(raw.dia),
    hora: first(raw.hora),
  });
  const allowed = new Set(manageableStaff(access.role, team).map((s) => s.id));
  const services = salon.services.filter((s) =>
    [...s.occupiedByStaff.keys()].some((id) => allowed.has(id)),
  );
  const service = services.find((s) => s.id === step.servicio);
  const staffOptions = service
    ? staffForService(salon, service).filter((s) => allowed.has(s.id))
    : [];
  const staff =
    staffOptions.length === 1
      ? staffOptions[0]
      : staffOptions.find((s) => s.id === step.profesional);

  const base = `/panel/salones/${salon.id}/agenda/nueva`;
  const href = (query: Record<string, string | undefined>) => {
    const clean: Record<string, string> = {};
    for (const [key, value] of Object.entries(query)) if (value) clean[key] = value;
    return { pathname: base, query: clean };
  };
  // El profesional que se estaba mirando en la agenda se recuerda entre pasos.
  const keepStaff = step.profesional;
  const back = (
    <p className="breadcrumb">
      <Link
        href={{
          pathname: `/panel/salones/${salon.id}/agenda`,
          query: {
            ...(step.dia ? { dia: step.dia } : {}),
            ...(keepStaff ? { profesional: keepStaff } : {}),
          },
        }}
      >
        {t("back")}
      </Link>
    </p>
  );

  const chosen = step.hora ? Temporal.Instant.from(step.hora) : undefined;
  const summary = (
    <dl className="booking-summary">
      {service ? (
        <div>
          <dt>{t("summaryService")}</dt>
          <dd>
            {service.name}{" "}
            <Link
              href={href({ profesional: keepStaff, dia: step.dia })}
              aria-label={`${t("changeChoice")}: ${t("summaryService")}`}
            >
              {t("changeChoice")}
            </Link>
          </dd>
        </div>
      ) : null}
      {service && staff ? (
        <div>
          <dt>{t("summaryStaff")}</dt>
          <dd>
            {staff.name}{" "}
            {staffOptions.length > 1 ? (
              <Link
                href={href({ servicio: service.id, dia: step.dia })}
                aria-label={`${t("changeChoice")}: ${t("summaryStaff")}`}
              >
                {t("changeChoice")}
              </Link>
            ) : null}
          </dd>
        </div>
      ) : null}
    </dl>
  );

  if (!service) {
    return (
      <div className="booking">
        {back}
        {first(raw.aviso) === "serieVacia" ? (
          <p className="error" role="alert">
            {t("series.notices.serieVacia")}
          </p>
        ) : null}
        <h1>{t("newTitle")}</h1>
        <p className="hint">{t("newHint")}</p>
        <h2>{t("chooseService")}</h2>
        {services.length === 0 ? (
          <p>{t("noServices")}</p>
        ) : (
          <ul className="choice-list">
            {services.map((s) => (
              <li key={s.id}>
                <Link
                  className="choice"
                  href={href({
                    servicio: s.id,
                    profesional: keepStaff,
                    dia: step.dia,
                    hora: step.hora,
                  })}
                >
                  <span className="choice-name">{s.name}</span>
                  <span className="choice-meta numeric">
                    {t("minutes", { minutes: s.minutes })}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  if (!staff) {
    return (
      <div className="booking">
        {back}
        <h1>{t("newTitle")}</h1>
        {summary}
        <h2>{t("chooseStaff")}</h2>
        <ul className="choice-list">
          {staffOptions.map((member) => (
            <li key={member.id}>
              <Link
                className="choice"
                href={href({
                  servicio: service.id,
                  profesional: member.id,
                  dia: step.dia,
                  hora: step.hora,
                })}
              >
                <span className="choice-name">{member.name}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const now = Temporal.Now.instant();
  const today = localDate(now, salon.timeZone);
  const days = await getAvailability(
    salon,
    service,
    staff.id,
    today,
    today.add({ days: DAYS_SHOWN - 1 }),
    { now, minLeadMinutes: 0, maxDaysAhead: DEFAULT_MAX_DAYS_AHEAD },
  );
  const chosenFree =
    chosen &&
    days.some((d) => d.slots.some((s) => s.start.epochNanoseconds === chosen.epochNanoseconds));

  if (chosen && chosenFree) {
    return (
      <div className="booking">
        {back}
        <h1>{t("clientTitle")}</h1>
        <dl className="booking-summary">
          <div>
            <dt>{t("summaryService")}</dt>
            <dd>{service.name}</dd>
          </div>
          <div>
            <dt>{t("summaryStaff")}</dt>
            <dd>{staff.name}</dd>
          </div>
          <div>
            <dt>{t("summaryTime")}</dt>
            <dd>
              {longDate(localDate(chosen, salon.timeZone), locale)},{" "}
              <span className="numeric">{timeLabel(chosen, salon.timeZone)}</span>{" "}
              <Link
                href={href({
                  servicio: service.id,
                  profesional: staff.id,
                  dia: localDate(chosen, salon.timeZone).toString(),
                })}
                aria-label={`${t("changeChoice")}: ${t("summaryTime")}`}
              >
                {t("changeChoice")}
              </Link>
            </dd>
          </div>
        </dl>
        <ManualAppointmentForm
          salonId={salon.id}
          serviceId={service.id}
          staffId={staff.id}
          startsAt={chosen.toString()}
          time={timeLabel(chosen, salon.timeZone)}
        />
      </div>
    );
  }

  return (
    <div className="booking">
      {back}
      <h1>{t("newTitle")}</h1>
      {summary}
      <h2>{t("chooseTime")}</h2>
      {chosen ? (
        <p className="error" role="alert">
          {t("errors.taken")}
        </p>
      ) : null}
      <TimePicker
        timeZone={salon.timeZone}
        salonHours={salon.staffHours.get(staff.id) ?? salon.salonHours}
        days={days}
        day={step.dia}
        hrefFor={(query) => href({ servicio: service.id, profesional: staff.id, ...query })}
      />
    </div>
  );
}
