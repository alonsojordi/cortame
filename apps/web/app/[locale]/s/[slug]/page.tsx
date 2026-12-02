import {
  ANY_STAFF,
  bookingStepSchema,
  MAX_COMBO_SERVICES,
  MIN_COMBO_SERVICES,
  Temporal,
} from "@cortame/core";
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
  comboTotals,
  getAvailability,
  getBookingSalon,
  getComboAvailability,
  getSalonHighlights,
  staffForServices,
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
    servicios: raw.servicios,
    profesional: first(raw.profesional),
    dia: first(raw.dia),
    hora: first(raw.hora),
  });

  // Uno o varios servicios (RF-15). Una dirección con servicios que no existen vuelve a elegirlos.
  const single = salon.services.find((s) => s.id === step.servicio);
  const several = step.servicios.flatMap((id) => salon.services.find((s) => s.id === id) ?? []);
  const comboValid =
    several.length === step.servicios.length &&
    several.length >= MIN_COMBO_SERVICES &&
    several.length <= MAX_COMBO_SERVICES;
  const services: BookingService[] = single ? [single] : comboValid ? several : [];
  const wantsSeveral = !single && (first(raw.varios) === "1" || step.servicios.length > 0);

  const staffOptions = services.length > 0 ? staffForServices(salon, services) : [];
  // Con un solo profesional, el paso "¿con quién?" sobra. Con varios servicios, "me da igual"
  // puede repartirlos entre personas, así que solo sobra si nadie hace todos.
  const onlyStaff =
    services.length === 1 && staffOptions.length === 1 ? staffOptions[0] : undefined;
  const skipStaff = Boolean(onlyStaff) || (services.length > 1 && staffOptions.length === 0);
  const staffChoice =
    onlyStaff?.id ??
    (services.length > 1 && staffOptions.length === 0
      ? ANY_STAFF
      : step.profesional === ANY_STAFF || staffOptions.some((s) => s.id === step.profesional)
        ? step.profesional
        : undefined);

  if (services.length === 0 && wantsSeveral) {
    return (
      <div className="booking">
        <SalonHeader salon={salon} />
        <SeveralStep salon={salon} chosen={step.servicios} submitted={first(raw.enviado) === "1"} />
      </div>
    );
  }

  if (services.length === 0) {
    // Portada del salón (propuesta C1): quién es, si está abierto y el hueco más próximo.
    const highlights = await getSalonHighlights(salon, DAYS_SHOWN);
    // Visita contada por origen (?o=, RF-3A): solo un contador, sin cookies ni datos personales.
    const requestHeaders = await headers();
    after(() => recordSalonVisit(salon.id, first(raw.o), requestHeaders));
    return (
      <div className="booking">
        <SalonCover salon={salon} />
        <SalonHero salon={salon} highlights={highlights} />
        <ServiceStep salon={salon} totalSteps={4} popularServiceId={highlights.popularServiceId} />
        <SalonHoursList salon={salon} />
        <CancellationPolicy salon={salon} />
        {highlights.next ? <SoonestBar salon={salon} next={highlights.next} /> : null}
      </div>
    );
  }

  return (
    <div className="booking">
      <SalonHeader salon={salon} />
      {!staffChoice ? (
        <StaffStep salon={salon} services={services} />
      ) : (
        <TimeOrDetails
          salon={salon}
          services={services}
          staffChoice={staffChoice}
          skipStaff={skipStaff}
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
  name,
  title,
}: {
  current: number;
  total: number;
  name: "stepService" | "stepStaff" | "stepTime" | "stepDetails";
  title: string;
}) {
  const t = await getTranslations("booking");
  return (
    <>
      <p className="booking-step">{t("step", { current, total, name: t(name) })}</p>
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
      <StepTitle current={1} total={totalSteps} name="stepService" title={t("serviceTitle")} />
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
      {salon.services.length >= MIN_COMBO_SERVICES ? (
        <p>
          <Link className="button-secondary" href={hrefFor(salon, { varios: "1" })}>
            {t("severalLink")}
          </Link>
        </p>
      ) : null}
    </>
  );
}

/** Elegir de dos a cuatro servicios en una sola reserva (RF-15). Sin JavaScript: un formulario GET. */
async function SeveralStep({
  salon,
  chosen,
  submitted,
}: {
  salon: BookingSalon;
  chosen: string[];
  submitted: boolean;
}) {
  const t = await getTranslations("booking");
  const locale = await getLocale();
  const tooFew = submitted && chosen.length < MIN_COMBO_SERVICES;
  const tooMany = submitted && chosen.length > MAX_COMBO_SERVICES;
  return (
    <>
      <StepTitle current={1} total={4} name="stepService" title={t("severalTitle")} />
      <p className="hint">{t("severalHint")}</p>
      {tooFew || tooMany ? (
        <p className="error" role="alert">
          {tooFew ? t("severalMin") : t("severalMax")}
        </p>
      ) : null}
      <form method="get" className="stack">
        <input type="hidden" name="varios" value="1" />
        <fieldset className="choice-group">
          <legend>{t("severalLegend")}</legend>
          <ul className="choice-list">
            {salon.services.map((service) => (
              <li key={service.id}>
                <label className="choice choice-check">
                  <input
                    type="checkbox"
                    name="servicios"
                    value={service.id}
                    defaultChecked={chosen.includes(service.id)}
                  />
                  <span className="choice-name">{service.name}</span>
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
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
        <button className="button-primary" type="submit" name="enviado" value="1">
          {t("severalSubmit")}
        </button>
      </form>
    </>
  );
}

function serviceQuery(services: readonly BookingService[]): Record<string, string> {
  return services.length === 1 && services[0]
    ? { servicio: services[0].id }
    : { servicios: services.map((s) => s.id).join(",") };
}

async function Summary({
  salon,
  services,
  staffName,
  startsAt,
  staffChangeable,
  staffChoice,
}: {
  salon: BookingSalon;
  services: readonly BookingService[];
  staffName?: string;
  startsAt?: Temporal.Instant;
  staffChangeable: boolean;
  staffChoice?: string;
}) {
  const t = await getTranslations("booking");
  const locale = await getLocale();
  const several = services.length > 1;
  const totals = comboTotals(services);
  return (
    <dl className="booking-summary">
      <div>
        <dt>{several ? t("summaryServices") : t("summaryService")}</dt>
        <dd>
          {services.map((s) => s.name).join(" + ")}{" "}
          <Link
            href={hrefFor(salon, several ? { varios: "1" } : {})}
            aria-label={`${t("change")}: ${several ? t("summaryServices") : t("summaryService")}`}
          >
            {t("change")}
          </Link>
        </dd>
      </div>
      {several ? (
        <>
          <div>
            <dt>{t("summaryDuration")}</dt>
            <dd className="numeric">{t("minutes", { minutes: totals.minutes })}</dd>
          </div>
          {totals.priceCents !== null ? (
            <div>
              <dt>{t("summaryPrice")}</dt>
              <dd className="numeric">
                {totals.priceFrom
                  ? t("priceFrom", { price: priceLabel(totals.priceCents, locale) })
                  : priceLabel(totals.priceCents, locale)}
              </dd>
            </div>
          ) : null}
        </>
      ) : null}
      {staffName ? (
        <div>
          <dt>{t("summaryStaff")}</dt>
          <dd>
            {staffName}{" "}
            {staffChangeable ? (
              <Link
                href={hrefFor(salon, serviceQuery(services))}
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
                  ...serviceQuery(services),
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

async function StaffStep({
  salon,
  services,
}: {
  salon: BookingSalon;
  services: readonly BookingService[];
}) {
  const t = await getTranslations("booking");
  const staff = staffForServices(salon, services);
  const several = services.length > 1;
  return (
    <>
      <StepTitle current={2} total={4} name="stepStaff" title={t("staffTitle")} />
      <Summary salon={salon} services={services} staffChangeable={false} />
      <ul className="choice-list">
        <li>
          <Link
            className="choice"
            href={hrefFor(salon, { ...serviceQuery(services), profesional: ANY_STAFF })}
          >
            <span className="choice-name">{t("anyStaff")}</span>
            <span className="hint">{several ? t("anyStaffSeveralHint") : t("anyStaffHint")}</span>
          </Link>
        </li>
        {staff.map((member) => (
          <li key={member.id}>
            <Link
              className="choice"
              href={hrefFor(salon, { ...serviceQuery(services), profesional: member.id })}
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
  services,
  staffChoice,
  skipStaff,
  day,
  startsAt,
}: {
  salon: BookingSalon;
  services: readonly BookingService[];
  staffChoice: string;
  skipStaff: boolean;
  day?: string;
  startsAt?: string;
}) {
  const t = await getTranslations("booking");
  const totalSteps = skipStaff ? 3 : 4;
  const now = Temporal.Now.instant();
  const today = localDate(now, salon.timeZone);
  const last = today.add({ days: DAYS_SHOWN - 1 });
  const days = services[0]
    ? services.length === 1
      ? await getAvailability(salon, services[0], staffChoice, today, last, { now })
      : await getComboAvailability(salon, services, staffChoice, today, last, { now })
    : [];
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
        <StepTitle
          current={totalSteps}
          total={totalSteps}
          name="stepDetails"
          title={t("detailsTitle")}
        />
        <Summary
          salon={salon}
          services={services}
          staffName={staffName}
          startsAt={chosen}
          staffChangeable={!skipStaff}
          staffChoice={staffChoice}
        />

        <CancellationPolicy salon={salon} />
        <BookingForm
          slug={salon.slug}
          salonName={salon.name}
          {...(services.length === 1 && services[0]
            ? { serviceId: services[0].id }
            : { serviceIds: services.map((s) => s.id) })}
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
      <StepTitle
        current={totalSteps - 1}
        total={totalSteps}
        name="stepTime"
        title={t("timeTitle")}
      />
      <Summary
        salon={salon}
        services={services}
        staffName={staffName}
        staffChangeable={!skipStaff}
      />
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
          hrefFor(salon, { ...serviceQuery(services), profesional: staffChoice, ...query })
        }
      />
    </>
  );
}
