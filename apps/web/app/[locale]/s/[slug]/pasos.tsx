import {
  ANY_STAFF,
  formatPhone,
  MAX_COMBO_SERVICES,
  MIN_COMBO_SERVICES,
  Temporal,
} from "@cortame/core";

import { getLocale, getTranslations } from "next-intl/server";

import { BookingForm } from "@/components/booking/booking-form";
import { isTestModeFromProcess } from "@/server/env/test-mode";
import { getPlatformSettings } from "@/server/admin/settings";

import { localDate, longDate, priceLabel, timeLabel } from "@/components/booking/format";
import { dayWindow } from "@/components/booking/day-window";
import { TimePicker } from "@/components/booking/time-picker";
import { Link } from "@/i18n/navigation";
import { newChallenge } from "@/server/booking/pow";

import { CancellationPolicy } from "@/components/salon/salon-profile";

import {
  comboTotals,
  getAvailability,
  getComboAvailability,
  type BookingSalon,
  type BookingService,
} from "@/server/booking/queries";

export async function StepTitle({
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

export function hrefFor(salon: BookingSalon, query: Record<string, string | undefined>) {
  const clean: Record<string, string> = {};
  for (const [key, value] of Object.entries(query)) if (value) clean[key] = value;
  return { pathname: `/s/${salon.slug}`, query: clean };
}

export async function ServiceStep({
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
export async function SeveralStep({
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

export function serviceQuery(services: readonly BookingService[]): Record<string, string> {
  return services.length === 1 && services[0]
    ? { servicio: services[0].id }
    : { servicios: services.map((s) => s.id).join(",") };
}

export async function Summary({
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

export async function StaffChips({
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

export async function TimeOrDetails({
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
