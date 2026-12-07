import {
  ANY_STAFF,
  bookingStepSchema,
  DEFAULT_MAX_DAYS_AHEAD,
  pickSlotStaff,
  resolveStaffChoice,
  Temporal,
} from "@cortame/core";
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
 * Apuntar una cita desde la agenda (RF-21, RF-28): por teléfono o en el mostrador. Dos
 * pantallas: servicio, profesional («me da igual» por defecto) y horas juntos, y los datos
 * del cliente. Mismo motor de huecos que la reserva online, pero sin antelación mínima y con
 * los servicios que no se reservan online.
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
  const [t, tBooking, locale, team, salon] = await Promise.all([
    getTranslations("agenda"),
    getTranslations("booking"),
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
  // Con una sola persona no hay nada que elegir. Si no, «me da igual» salvo que se haya
  // elegido a alguien (por ejemplo, desde su columna de la agenda).
  const onlyStaff = staffOptions.length === 1 ? staffOptions[0] : undefined;
  const staffChoice = resolveStaffChoice(
    staffOptions.map((s) => s.id),
    step.profesional,
  );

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
            ...(keepStaff && keepStaff !== ANY_STAFF ? { profesional: keepStaff } : {}),
          },
        }}
      >
        {t("back")}
      </Link>
    </p>
  );

  let days: Awaited<ReturnType<typeof getAvailability>> = [];
  let chosen: Temporal.Instant | undefined;
  let chosenStaffId: string | undefined;
  if (service) {
    const now = Temporal.Now.instant();
    const today = localDate(now, salon.timeZone);
    days = await getAvailability(
      salon,
      service,
      staffChoice,
      today,
      today.add({ days: DAYS_SHOWN - 1 }),
      { now, minLeadMinutes: 0, maxDaysAhead: DEFAULT_MAX_DAYS_AHEAD, onlyStaff: allowed },
    );
    const wanted = step.hora ? Temporal.Instant.from(step.hora) : undefined;
    chosen = wanted;
    const slot = wanted
      ? days
          .flatMap((d) => d.slots)
          .find((s) => s.start.epochNanoseconds === wanted.epochNanoseconds)
      : undefined;
    // Con «me da igual», la cita va a la primera persona libre a esa hora a quien se puede apuntar.
    chosenStaffId = slot ? pickSlotStaff(slot.staffIds, allowed) : undefined;
  }
  const chosenStaff = staffOptions.find((s) => s.id === chosenStaffId);

  // Segunda pantalla: los datos del cliente.
  if (service && chosen && chosenStaff) {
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
            <dd>{chosenStaff.name}</dd>
          </div>
          <div>
            <dt>{t("summaryTime")}</dt>
            <dd>
              {longDate(localDate(chosen, salon.timeZone), locale)},{" "}
              <span className="numeric">{timeLabel(chosen, salon.timeZone)}</span>{" "}
              <Link
                href={href({
                  servicio: service.id,
                  profesional: staffChoice,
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
          staffId={chosenStaff.id}
          startsAt={chosen.toString()}
          time={timeLabel(chosen, salon.timeZone)}
        />
      </div>
    );
  }

  // Primera pantalla: servicio, profesional y horas.
  const staffChips = [{ id: ANY_STAFF, name: tBooking("anyStaff") }, ...staffOptions];
  return (
    <div className="booking">
      {back}
      {first(raw.aviso) === "serieVacia" ? (
        <p className="error" role="alert">
          {t("series.notices.serieVacia")}
        </p>
      ) : null}
      <h1>{t("newTitle")}</h1>
      {services.length === 0 ? (
        <p>{t("noServices")}</p>
      ) : (
        <nav aria-labelledby="nueva-servicio">
          <h2 id="nueva-servicio">{t("chooseService")}</h2>
          <ul className="chips chips-wrap">
            {services.map((s) => (
              <li key={s.id}>
                <Link
                  className="chip"
                  href={href({
                    servicio: s.id,
                    profesional: keepStaff,
                    dia: step.dia,
                    hora: step.hora,
                  })}
                  {...(s.id === service?.id ? { "aria-current": "true" as const } : {})}
                >
                  {s.name}
                  <span className="numeric chip-meta">{t("minutes", { minutes: s.minutes })}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
      {service ? (
        <>
          {onlyStaff ? null : (
            <nav aria-labelledby="nueva-profesional">
              <h2 id="nueva-profesional">{t("chooseStaff")}</h2>
              <ul className="chips chips-wrap">
                {staffChips.map((option) => (
                  <li key={option.id}>
                    <Link
                      className="chip"
                      href={href({ servicio: service.id, profesional: option.id, dia: step.dia })}
                      {...(option.id === staffChoice ? { "aria-current": "true" as const } : {})}
                    >
                      {option.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}
          <h2>{t("chooseTime")}</h2>
          {chosen ? (
            <p className="error" role="alert">
              {t("errors.taken")}
            </p>
          ) : null}
          <TimePicker
            timeZone={salon.timeZone}
            salonHours={
              staffChoice === ANY_STAFF
                ? salon.salonHours
                : (salon.staffHours.get(staffChoice) ?? salon.salonHours)
            }
            days={days}
            day={step.dia}
            hrefFor={(query) => href({ servicio: service.id, profesional: staffChoice, ...query })}
          />
        </>
      ) : null}
    </div>
  );
}
