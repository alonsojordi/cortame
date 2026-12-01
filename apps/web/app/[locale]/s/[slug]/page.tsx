import { ANY_STAFF, bookingStepSchema, Temporal } from "@cortame/core";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { BookingForm } from "@/components/booking/booking-form";
import { isTestModeFromProcess } from "@/server/env/test-mode";
import { localDate, longDate, priceLabel, timeLabel } from "@/components/booking/format";
import { DAYS_SHOWN, TimePicker } from "@/components/booking/time-picker";
import { Link } from "@/i18n/navigation";
import { newChallenge } from "@/server/booking/pow";
import { isDemoSalon } from "@/server/demo/queries";
import { openState } from "@/components/booking/open-state";
import { SalonMark } from "@/components/salon/salon-mark";
import {
  CancellationPolicy,
  SalonCover,
  SalonHoursList,
  SalonLinks,
} from "@/components/salon/salon-profile";
import { recordSalonVisit } from "@/server/share/visits";
import {
  getAvailability,
  getBookingSalon,
  getSalonHighlights,
  staffForService,
  type BookingSalon,
  type BookingService,
  type SalonHighlights,
} from "@/server/booking/queries";

type Search = Promise<Record<string, string | string[] | undefined>>;
type Params = Promise<{ slug: string }>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const salon = await getBookingSalon(slug);
  if (!salon) return {};
  const t = await getTranslations("booking");
  return { title: t("metaTitle", { salon: salon.name }) };
}

/**
 * Página pública de reserva (RF-30, RF-31, RF-32, RF-33). Una tarea por pantalla y cada
 * paso en la dirección, para que el botón de volver del móvil funcione. Todo se pinta en
 * el servidor: el navegador solo ejecuta JavaScript en el formulario de datos.
 */
export default async function BookingPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Search;
}) {
  const { slug } = await params;
  const salon = await getBookingSalon(slug);
  if (!salon) notFound();

  const raw = await searchParams;
  const step = bookingStepSchema.parse({
    servicio: first(raw.servicio),
    profesional: first(raw.profesional),
    dia: first(raw.dia),
    hora: first(raw.hora),
  });

  const service = salon.services.find((s) => s.id === step.servicio);
  const staffOptions = service ? staffForService(salon, service) : [];
  // Con un solo profesional, el paso "¿con quién?" sobra.
  const onlyStaff = staffOptions.length === 1 ? staffOptions[0] : undefined;
  const staffChoice =
    onlyStaff?.id ??
    (step.profesional === ANY_STAFF || staffOptions.some((s) => s.id === step.profesional)
      ? step.profesional
      : undefined);

  if (!service) {
    // Portada del salón (propuesta C1): quién es, si está abierto y el hueco más próximo.
    const highlights = await getSalonHighlights(salon, DAYS_SHOWN);
    // Visita contada por origen (?o=, RF-3A): solo un contador, sin cookies ni datos personales.
    const requestHeaders = await headers();
    after(() => recordSalonVisit(salon.id, first(raw.o), requestHeaders));
    return (
      <div className="booking">
        <SalonCover salon={salon} />
        <SalonHero salon={salon} highlights={highlights} />
        <CancellationPolicy salon={salon} />
        <ServiceStep salon={salon} totalSteps={4} popularServiceId={highlights.popularServiceId} />
        <SalonHoursList salon={salon} />
        {highlights.next ? <SoonestBar salon={salon} next={highlights.next} /> : null}
      </div>
    );
  }

  return (
    <div className="booking">
      <SalonHeader salon={salon} />
      {!staffChoice ? (
        <StaffStep salon={salon} service={service} />
      ) : (
        <TimeOrDetails
          salon={salon}
          service={service}
          staffChoice={staffChoice}
          skipStaff={Boolean(onlyStaff)}
          day={step.dia}
          startsAt={step.hora}
        />
      )}
    </div>
  );
}

async function SalonHeader({ salon }: { salon: BookingSalon }) {
  // Salón demo (ADR 0012): lo que se escriba aquí lo verá cualquiera que entre como gestor demo.
  const [demo, t] = await Promise.all([isDemoSalon(salon.id), getTranslations("demo")]);
  return (
    <div className="booking-salon">
      <SalonMark salon={salon} />
      <div className="booking-salon-text">
        <p className="booking-salon-name">{salon.name}</p>
        {salon.address ? <p className="hint">{salon.address}</p> : null}
        {demo ? (
          <p className="notice" role="note">
            {t("salonNotice")}
          </p>
        ) : null}
      </div>
    </div>
  );
}

async function SalonHero({
  salon,
  highlights,
}: {
  salon: BookingSalon;
  highlights: SalonHighlights;
}) {
  const [t, demo, tDemo, locale] = await Promise.all([
    getTranslations("booking"),
    isDemoSalon(salon.id),
    getTranslations("demo"),
    getLocale(),
  ]);
  const now = Temporal.Now.instant();
  const state = openState(now, salon.salonHours, salon.timeZone, highlights.closedToday);
  const next = highlights.next;
  return (
    <section className="salon-hero" aria-labelledby="salon-name">
      <div className="booking-salon">
        <SalonMark salon={salon} />
        <div className="booking-salon-text">
          <p className="booking-salon-name" id="salon-name">
            {salon.name}
          </p>
          {salon.address ? <p className="hint">{salon.address}</p> : null}
        </div>
      </div>
      {demo ? (
        <p className="notice" role="note">
          {tDemo("salonNotice")}
        </p>
      ) : null}
      <ul className="salon-facts">
        <li data-open={state.kind === "open" ? "true" : undefined}>
          {state.kind === "open"
            ? t("openUntil", { time: timeLabel(state.until, salon.timeZone) })
            : state.kind === "opens"
              ? t("opensAt", { time: timeLabel(state.at, salon.timeZone) })
              : t("closedNow")}
        </li>
        {salon.staff.length > 0 ? <li>{t("staffCount", { count: salon.staff.length })}</li> : null}
        {salon.phone ? (
          <li>
            <a href={`tel:${salon.phone}`}>{t("call")}</a>
          </li>
        ) : null}
      </ul>
      <SalonLinks salon={salon} />
      {next ? (
        <div className="salon-next">
          <p>
            <span className="hint">{t("nextFree", { service: next.service.name })}</span>
            <strong className="salon-next-time">
              {t("soonestWhen", {
                day: relativeDay(next.date, now, salon.timeZone, locale, t("today"), t("tomorrow")),
                time: timeLabel(next.startsAt, salon.timeZone),
              })}
            </strong>
          </p>
          <Link
            className="button-secondary"
            href={hrefFor(salon, { servicio: next.service.id, profesional: ANY_STAFF })}
          >
            {t("seeTimes")}
          </Link>
        </div>
      ) : null}
    </section>
  );
}

/** "hoy", "mañana" o el día de la semana. */
function relativeDay(
  date: Temporal.PlainDate,
  now: Temporal.Instant,
  timeZone: string,
  locale: string,
  todayLabel: string,
  tomorrowLabel: string,
): string {
  const today = now.toZonedDateTimeISO(timeZone).toPlainDate();
  if (date.equals(today)) return todayLabel;
  if (date.equals(today.add({ days: 1 }))) return tomorrowLabel;
  return longDate(date, locale);
}

/** Botón fijo abajo, a mano del pulgar: reserva el hueco más próximo (propuesta C1). */
async function SoonestBar({
  salon,
  next,
}: {
  salon: BookingSalon;
  next: NonNullable<SalonHighlights["next"]>;
}) {
  const t = await getTranslations("booking");
  return (
    <div className="soonest-bar">
      <Link
        className="button-primary"
        href={hrefFor(salon, {
          servicio: next.service.id,
          profesional: ANY_STAFF,
          dia: next.date.toString(),
          hora: next.startsAt.toString(),
        })}
      >
        {t("bookSoonest")}
      </Link>
    </div>
  );
}

async function StepTitle({
  current,
  total,
  title,
}: {
  current: number;
  total: number;
  title: string;
}) {
  const t = await getTranslations("booking");
  return (
    <>
      <p className="booking-step">
        {/* Una púa por paso: llenas las hechas y la actual. Decorativo: el texto lo dice. */}
        <span className="step-teeth" aria-hidden="true">
          {Array.from({ length: total }, (_, i) => (
            <span key={i} data-done={i < current ? "true" : undefined} />
          ))}
        </span>
        {t("step", { current, total })}
      </p>
      <h1>{title}</h1>
    </>
  );
}

function hrefFor(salon: BookingSalon, query: Record<string, string | undefined>) {
  const clean: Record<string, string> = {};
  for (const [key, value] of Object.entries(query)) if (value) clean[key] = value;
  return { pathname: `/s/${salon.slug}`, query: clean };
}

async function ServiceStep({
  salon,
  totalSteps,
  popularServiceId = null,
}: {
  salon: BookingSalon;
  totalSteps: number;
  popularServiceId?: string | null;
}) {
  const t = await getTranslations("booking");
  const locale = await getLocale();
  if (salon.services.length === 0) {
    return (
      <>
        <h1>{t("serviceTitle")}</h1>
        <p>{t("noServices")}</p>
        {salon.phone ? (
          <p>
            <a className="button-primary" href={`tel:${salon.phone}`}>
              {t("callSalon", { phone: salon.phone })}
            </a>
          </p>
        ) : null}
      </>
    );
  }
  return (
    <>
      <StepTitle current={1} total={totalSteps} title={t("serviceTitle")} />
      <ul className="choice-list">
        {salon.services.map((service) => (
          <li key={service.id}>
            <Link className="choice" href={hrefFor(salon, { servicio: service.id })}>
              <span className="choice-name">
                {service.name}
                {service.id === popularServiceId ? (
                  <span className="choice-popular">{t("popular")}</span>
                ) : null}
              </span>
              <span className="choice-meta">
                <span className="numeric">{t("minutes", { minutes: service.minutes })}</span>
                {service.priceCents !== null ? (
                  <span className="numeric">
                    {service.priceFrom
                      ? t("priceFrom", { price: priceLabel(service.priceCents, locale) })
                      : priceLabel(service.priceCents, locale)}
                  </span>
                ) : null}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

async function Summary({
  salon,
  service,
  staffName,
  startsAt,
  staffChangeable,
  staffChoice,
}: {
  salon: BookingSalon;
  service: BookingService;
  staffName?: string;
  startsAt?: Temporal.Instant;
  staffChangeable: boolean;
  staffChoice?: string;
}) {
  const t = await getTranslations("booking");
  const locale = await getLocale();
  return (
    <dl className="booking-summary">
      <div>
        <dt>{t("summaryService")}</dt>
        <dd>
          {service.name}{" "}
          <Link href={hrefFor(salon, {})} aria-label={`${t("change")}: ${t("summaryService")}`}>
            {t("change")}
          </Link>
        </dd>
      </div>
      {staffName ? (
        <div>
          <dt>{t("summaryStaff")}</dt>
          <dd>
            {staffName}{" "}
            {staffChangeable ? (
              <Link
                href={hrefFor(salon, { servicio: service.id })}
                aria-label={`${t("change")}: ${t("summaryStaff")}`}
              >
                {t("change")}
              </Link>
            ) : null}
          </dd>
        </div>
      ) : null}
      {startsAt ? (
        <div>
          <dt>{t("summaryTime")}</dt>
          <dd>
            {longDate(localDate(startsAt, salon.timeZone), locale)},{" "}
            <span className="numeric">{timeLabel(startsAt, salon.timeZone)}</span>{" "}
            {staffChoice ? (
              <Link
                href={hrefFor(salon, {
                  servicio: service.id,
                  profesional: staffChoice,
                  dia: localDate(startsAt, salon.timeZone).toString(),
                })}
                aria-label={`${t("change")}: ${t("summaryTime")}`}
              >
                {t("change")}
              </Link>
            ) : null}
          </dd>
        </div>
      ) : null}
    </dl>
  );
}

async function StaffStep({ salon, service }: { salon: BookingSalon; service: BookingService }) {
  const t = await getTranslations("booking");
  const staff = staffForService(salon, service);
  return (
    <>
      <StepTitle current={2} total={4} title={t("staffTitle")} />
      <Summary salon={salon} service={service} staffChangeable={false} />
      <ul className="choice-list">
        <li>
          <Link
            className="choice"
            href={hrefFor(salon, { servicio: service.id, profesional: ANY_STAFF })}
          >
            <span className="choice-name">{t("anyStaff")}</span>
            <span className="hint">{t("anyStaffHint")}</span>
          </Link>
        </li>
        {staff.map((member) => (
          <li key={member.id}>
            <Link
              className="choice"
              href={hrefFor(salon, { servicio: service.id, profesional: member.id })}
            >
              <span className="choice-name">{member.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

async function TimeOrDetails({
  salon,
  service,
  staffChoice,
  skipStaff,
  day,
  startsAt,
}: {
  salon: BookingSalon;
  service: BookingService;
  staffChoice: string;
  skipStaff: boolean;
  day?: string;
  startsAt?: string;
}) {
  const t = await getTranslations("booking");
  const totalSteps = skipStaff ? 3 : 4;
  const now = Temporal.Now.instant();
  const today = localDate(now, salon.timeZone);
  const days = await getAvailability(
    salon,
    service,
    staffChoice,
    today,
    today.add({ days: DAYS_SHOWN - 1 }),
    { now },
  );
  const staffName =
    staffChoice === ANY_STAFF ? t("anyStaff") : salon.staff.find((s) => s.id === staffChoice)?.name;

  const chosen = startsAt ? Temporal.Instant.from(startsAt) : undefined;
  const chosenSlot = chosen
    ? days.flatMap((d) => d.slots).find((s) => s.start.epochNanoseconds === chosen.epochNanoseconds)
    : undefined;

  if (chosen && chosenSlot) {
    const challenge = await newChallenge();
    return (
      <>
        <StepTitle current={totalSteps} total={totalSteps} title={t("detailsTitle")} />
        <Summary
          salon={salon}
          service={service}
          staffName={staffName}
          startsAt={chosen}
          staffChangeable={!skipStaff}
          staffChoice={staffChoice}
        />

        <CancellationPolicy salon={salon} />
        <BookingForm
          slug={salon.slug}
          salonName={salon.name}
          serviceId={service.id}
          staffId={staffChoice}
          startsAt={chosen.toString()}
          time={timeLabel(chosen, salon.timeZone)}
          challenge={challenge}
          testMode={isTestModeFromProcess()}
        />
      </>
    );
  }

  return (
    <>
      <StepTitle current={totalSteps - 1} total={totalSteps} title={t("timeTitle")} />
      <Summary salon={salon} service={service} staffName={staffName} staffChangeable={!skipStaff} />
      {chosen ? (
        <p className="error" role="alert">
          {t("errors.slotGone")}
        </p>
      ) : null}
      <TimePicker
        timeZone={salon.timeZone}
        salonHours={salon.salonHours}
        days={days}
        day={day}
        hrefFor={(query) =>
          hrefFor(salon, { servicio: service.id, profesional: staffChoice, ...query })
        }
      />
    </>
  );
}
