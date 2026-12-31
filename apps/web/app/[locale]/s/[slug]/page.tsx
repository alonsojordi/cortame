import {
  ANY_STAFF,
  bookingStepSchema,
  formatPhone,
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
import { getPlatformSettings } from "@/server/admin/settings";
import { NumericText } from "@/components/numeric-text";
import { localDate, longDate, priceLabel, timeLabel } from "@/components/booking/format";
import { dayWindow } from "@/components/booking/day-window";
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
import { InfoTip } from "@/components/info-tip";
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
      : (staffOptions.find((s) => s.id === step.profesional)?.id ?? ANY_STAFF));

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
    const tCommon = await getTranslations("common");
    // Primero se marca un servicio y luego se reserva (ADR 0037). Con un solo servicio ya viene marcado.
    const selected =
      salon.services.length === 1
        ? salon.services[0]
        : salon.services.find((s) => s.id === first(raw.elegido));
    const soonest = selected ? await soonestFor(salon, selected) : null;
    // Visita contada por origen (?o=, RF-3A): solo un contador, sin cookies ni datos personales.
    const requestHeaders = await headers();
    after(() => recordSalonVisit(salon.id, first(raw.o), requestHeaders));
    return (
      <div className="booking">
        <SalonCover salon={salon} />
        <SalonHero salon={salon} highlights={highlights} />
        <ServiceStep
          salon={salon}
          totalSteps={3}
          popularServiceId={highlights.popularServiceId}
          selectedId={selected?.id ?? null}
        />
        <details className="more-info">
          <summary>{tCommon("moreInfo")}</summary>
          <SalonHoursList salon={salon} />
          <SalonLinks salon={salon} />
          <CancellationPolicy salon={salon} />
        </details>
        <SoonestBar salon={salon} selected={selected ?? null} next={soonest} />
      </div>
    );
  }

  return (
    <div className="booking">
      <SalonHeader salon={salon} />
      <TimeOrDetails
        salon={salon}
        services={services}
        staffChoice={staffChoice}
        staffOptions={staffOptions}
        skipStaff={skipStaff}
        day={step.dia}
        startsAt={step.hora}
      />
    </div>
  );
}

async function SalonHeader({ salon }: { salon: BookingSalon }) {
  // Salón demo (ADR 0012): lo que se escriba aquí lo verá cualquiera que entre como gestor demo.
  const [demo, t, tCommon] = await Promise.all([
    isDemoSalon(salon.id),
    getTranslations("demo"),
    getTranslations("common"),
  ]);
  return (
    <div className="booking-salon booking-salon-compact">
      <SalonMark salon={salon} />
      <div className="booking-salon-text">
        {demo ? (
          <InfoTip label={tCommon("moreInfo")} text={t("salonNotice")}>
            <p className="booking-salon-name">{salon.name}</p>
          </InfoTip>
        ) : (
          <p className="booking-salon-name">{salon.name}</p>
        )}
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
  const [t, demo, tDemo] = await Promise.all([
    getTranslations("booking"),
    isDemoSalon(salon.id),
    getTranslations("demo"),
  ]);
  const now = Temporal.Now.instant();
  const state = openState(now, salon.salonHours, salon.timeZone, highlights.closedToday);
  return (
    <section className="salon-hero" aria-labelledby="salon-name">
      <div className="booking-salon">
        <SalonMark salon={salon} />
        <div className="booking-salon-text">
          <p className="booking-salon-name" id="salon-name">
            {salon.name}
          </p>
          {salon.address ? (
            <p className="hint">
              <NumericText text={salon.address} />
            </p>
          ) : null}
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
        {salon.phone ? (
          <li>
            <a className="link-block" href={`tel:${salon.phone}`}>
              {t("call")}
            </a>
          </li>
        ) : null}
      </ul>
    </section>
  );
}

/** El primer hueco libre del servicio elegido, con cualquier profesional. */
async function soonestFor(salon: BookingSalon, service: BookingService) {
  const today = localDate(Temporal.Now.instant(), salon.timeZone);
  const days = await getAvailability(
    salon,
    service,
    ANY_STAFF,
    today,
    today.add({ days: DAYS_SHOWN - 1 }),
    { now: Temporal.Now.instant() },
  );
  const day = days.find((d) => d.slots.length > 0);
  const slot = day?.slots[0];
  return day && slot ? { date: day.date, startsAt: slot.start } : null;
}

/**
 * Botones fijos abajo, a mano del pulgar. «Reservar lo antes posible» no se puede pulsar hasta
 * que haya un servicio marcado: dice «Elige un servicio» (ADR 0037).
 */
async function SoonestBar({
  salon,
  selected,
  next,
}: {
  salon: BookingSalon;
  selected: BookingService | null;
  next: { date: Temporal.PlainDate; startsAt: Temporal.Instant } | null;
}) {
  const t = await getTranslations("booking");
  if (salon.services.length === 0) return null;
  return (
    <div className="soonest-bar">
      {!selected ? (
        <button className="button-primary" type="button" disabled>
          {t("chooseService")}
        </button>
      ) : (
        <>
          {next ? (
            <Link
              className="button-primary"
              href={hrefFor(salon, {
                servicio: selected.id,
                profesional: ANY_STAFF,
                dia: next.date.toString(),
                hora: next.startsAt.toString(),
              })}
            >
              {t("bookSoonest")}
            </Link>
          ) : null}
          <Link
            className={next ? "button-secondary" : "button-primary"}
            href={hrefFor(salon, { servicio: selected.id })}
          >
            {t("pickDayAndTime")}
          </Link>
        </>
      )}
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
  name: "stepService" | "stepTime" | "stepDetails";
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
  selectedId = null,
}: {
  salon: BookingSalon;
  totalSteps: number;
  popularServiceId?: string | null;
  selectedId?: string | null;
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
              {t.rich("callSalon", {
                phone: formatPhone(salon.phone),
                num: (chunks) => <span className="numeric-inline">{chunks}</span>,
              })}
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
            <Link
              className="choice choice-select"
              href={hrefFor(salon, { elegido: service.id })}
              {...(service.id === selectedId ? { "aria-current": "true" as const } : {})}
            >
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
      <StepTitle current={1} total={3} name="stepService" title={t("severalTitle")} />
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
                href={hrefFor(salon, {
                  ...serviceQuery(services),
                  ...(staffChoice ? { profesional: staffChoice } : {}),
                })}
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

async function StaffChips({
  salon,
  services,
  staffOptions,
  staffChoice,
}: {
  salon: BookingSalon;
  services: readonly BookingService[];
  staffOptions: readonly { id: string; name: string }[];
  staffChoice: string;
}) {
  const t = await getTranslations("booking");
  const options = [{ id: ANY_STAFF, name: t("anyStaff") }, ...staffOptions];
  return (
    <nav aria-labelledby="staff-chips-label">
      <p id="staff-chips-label" className="booking-chips-label">
        {t("summaryStaff")}
      </p>
      <ul className="chips chips-wrap">
        {options.map((option) => (
          <li key={option.id}>
            <Link
              className="chip"
              href={hrefFor(salon, { ...serviceQuery(services), profesional: option.id })}
              {...(option.id === staffChoice ? { "aria-current": "true" as const } : {})}
            >
              {option.name}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

async function TimeOrDetails({
  salon,
  services,
  staffChoice,
  staffOptions,
  skipStaff,
  day,
  startsAt,
}: {
  salon: BookingSalon;
  services: readonly BookingService[];
  staffChoice: string;
  staffOptions: readonly { id: string; name: string }[];
  skipStaff: boolean;
  day?: string;
  startsAt?: string;
}) {
  const t = await getTranslations("booking");
  const totalSteps = 3;
  const now = Temporal.Now.instant();
  const today = localDate(now, salon.timeZone);
  const window = dayWindow(today, day, salon.maxDaysAhead);
  const days = services[0]
    ? services.length === 1
      ? await getAvailability(salon, services[0], staffChoice, window.start, window.end, { now })
      : await getComboAvailability(salon, services, staffChoice, window.start, window.end, { now })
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
          whatsappReminders={(await getPlatformSettings()).whatsappReminders}
        />
        <CancellationPolicy salon={salon} />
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
        {...(skipStaff ? { staffName } : {})}
        staffChangeable={false}
      />
      {skipStaff ? null : (
        <StaffChips
          salon={salon}
          services={services}
          staffOptions={staffOptions}
          staffChoice={staffChoice}
        />
      )}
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
        today={today}
        more={window}
        notBefore={Temporal.Now.instant().add({ minutes: salon.minNoticeMinutes })}
        hrefFor={(query) =>
          hrefFor(salon, { ...serviceQuery(services), profesional: staffChoice, ...query })
        }
      />
    </>
  );
}
