import { ANY_STAFF, bookingStepSchema, Temporal } from "@cortame/core";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { BookingForm } from "@/components/booking/booking-form";
import { isTestModeFromProcess } from "@/server/env/test-mode";
import { localDate, longDate, priceLabel, timeLabel } from "@/components/booking/format";
import { DAYS_SHOWN, TimePicker } from "@/components/booking/time-picker";
import { Link } from "@/i18n/navigation";
import { newChallenge } from "@/server/booking/pow";
import { isDemoSalon } from "@/server/demo/queries";
import {
  getAvailability,
  getBookingSalon,
  staffForService,
  type BookingSalon,
  type BookingService,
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

  return (
    <div className="booking">
      <SalonHeader salon={salon} />
      {!service ? (
        <ServiceStep salon={salon} totalSteps={4} />
      ) : !staffChoice ? (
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
      {/* Sin foto, la inicial del salón sobre desinfectante (05-diseno.md §7). Decorativa. */}
      <span className="salon-initial" aria-hidden="true">
        {initial(salon.name)}
      </span>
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

/** Primera letra del nombre (sin partir un emoji ni una letra compuesta). */
function initial(name: string): string {
  return (Array.from(name.trim())[0] ?? "").toLocaleUpperCase();
}

function hrefFor(salon: BookingSalon, query: Record<string, string | undefined>) {
  const clean: Record<string, string> = {};
  for (const [key, value] of Object.entries(query)) if (value) clean[key] = value;
  return { pathname: `/s/${salon.slug}`, query: clean };
}

async function ServiceStep({ salon, totalSteps }: { salon: BookingSalon; totalSteps: number }) {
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
