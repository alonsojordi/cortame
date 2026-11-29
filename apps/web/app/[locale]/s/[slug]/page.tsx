import { ANY_STAFF, bookingStepSchema, dayComb, Temporal, type DaySlots } from "@cortame/core";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { BookingForm } from "@/components/booking/booking-form";
import { Comb } from "@/components/booking/comb";
import {
  localDate,
  longDate,
  priceLabel,
  shortWeekday,
  timeLabel,
} from "@/components/booking/format";
import { Link } from "@/i18n/navigation";
import { newChallenge } from "@/server/booking/pow";
import {
  getAvailability,
  getBookingSalon,
  staffForService,
  type BookingSalon,
  type BookingService,
} from "@/server/booking/queries";

/** Días que enseña la tira de días: dos semanas. */
const DAYS_SHOWN = 14;
/** Las horas antes de esta van en "mañana" y las demás en "tarde". */
const AFTERNOON_FROM = Temporal.PlainTime.from("14:00");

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
  const done = first(raw.paso) === "hecho";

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
      {done && service && step.hora ? (
        <Done salon={salon} service={service} staffId={step.profesional} startsAt={step.hora} />
      ) : !service ? (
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

function SalonHeader({ salon }: { salon: BookingSalon }) {
  return (
    <div className="booking-salon">
      <p className="booking-salon-name">{salon.name}</p>
      {salon.address ? <p className="hint">{salon.address}</p> : null}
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
      <p className="booking-step">{t("step", { current, total })}</p>
      <h1>{title}</h1>
    </>
  );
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
  const locale = await getLocale();
  const totalSteps = skipStaff ? 3 : 4;
  const now = Temporal.Now.instant();
  const today = localDate(now, salon.timeZone);
  const days = await getAvailability(
    salon,
    service,
    staffChoice,
    today,
    today.add({ days: DAYS_SHOWN - 1 }),
    now,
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
        />
      </>
    );
  }

  const selected =
    days.find((d) => d.date.toString() === day) ?? days.find((d) => d.slots.length > 0) ?? days[0];
  const firstFree = days.find((d) => d.slots.length > 0);

  return (
    <>
      <StepTitle current={totalSteps - 1} total={totalSteps} title={t("timeTitle")} />
      <Summary salon={salon} service={service} staffName={staffName} staffChangeable={!skipStaff} />
      {chosen ? (
        <p className="error" role="alert">
          {t("errors.slotGone")}
        </p>
      ) : null}
      {!firstFree ? (
        <p>{t("noSlotsAtAll")}</p>
      ) : (
        <>
          <nav aria-label={t("days")}>
            <ul className="day-strip">
              {days.map((d) => (
                <li key={d.date.toString()}>
                  <Link
                    className="day"
                    data-empty={d.slots.length === 0 ? "true" : undefined}
                    aria-current={d === selected ? "date" : undefined}
                    href={hrefFor(salon, {
                      servicio: service.id,
                      profesional: staffChoice,
                      dia: d.date.toString(),
                    })}
                  >
                    <span>{dayName(d, today, locale, t("today"), t("tomorrow"))}</span>
                    <span className="numeric">{d.date.day}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          {selected ? (
            <DayTimes
              salon={salon}
              service={service}
              staffChoice={staffChoice}
              day={selected}
              firstFree={firstFree}
            />
          ) : null}
        </>
      )}
    </>
  );
}

function dayName(
  d: DaySlots,
  today: Temporal.PlainDate,
  locale: string,
  todayLabel: string,
  tomorrowLabel: string,
) {
  if (d.date.equals(today)) return todayLabel;
  if (d.date.equals(today.add({ days: 1 }))) return tomorrowLabel;
  return shortWeekday(d.date, locale);
}

async function DayTimes({
  salon,
  service,
  staffChoice,
  day,
  firstFree,
}: {
  salon: BookingSalon;
  service: BookingService;
  staffChoice: string;
  day: DaySlots;
  firstFree: DaySlots;
}) {
  const t = await getTranslations("booking");
  const locale = await getLocale();
  const comb = dayComb(day.date, salon.salonHours, salon.timeZone, day.slots);
  const groups = [
    {
      label: t("morning"),
      slots: day.slots.filter(
        (s) =>
          Temporal.PlainTime.compare(
            s.start.toZonedDateTimeISO(salon.timeZone).toPlainTime(),
            AFTERNOON_FROM,
          ) < 0,
      ),
    },
    {
      label: t("afternoon"),
      slots: day.slots.filter(
        (s) =>
          Temporal.PlainTime.compare(
            s.start.toZonedDateTimeISO(salon.timeZone).toPlainTime(),
            AFTERNOON_FROM,
          ) >= 0,
      ),
    },
  ].filter((g) => g.slots.length > 0);

  return (
    <section className="day-times" aria-labelledby="dia-elegido">
      <h2 id="dia-elegido">{longDate(day.date, locale)}</h2>
      {comb.length > 0 ? (
        <Comb
          teeth={comb.map((tooth) => ({
            free: tooth.free,
            label: timeLabel(tooth.start, salon.timeZone),
          }))}
          label={t("comb", { free: comb.filter((c) => c.free).length, total: comb.length })}
        />
      ) : null}
      {day.slots.length === 0 ? (
        <>
          <p>{t("noSlotsDay")}</p>
          <p>
            <Link
              className="button-secondary"
              href={hrefFor(salon, {
                servicio: service.id,
                profesional: staffChoice,
                dia: firstFree.date.toString(),
              })}
            >
              {t("firstFreeDay")}
            </Link>
          </p>
        </>
      ) : (
        groups.map((group) => (
          <div key={group.label} className="time-group">
            <h3>{group.label}</h3>
            <ul className="times">
              {group.slots.map((slot) => (
                <li key={slot.start.toString()}>
                  <Link
                    className="time"
                    href={hrefFor(salon, {
                      servicio: service.id,
                      profesional: staffChoice,
                      dia: day.date.toString(),
                      hora: slot.start.toString(),
                    })}
                  >
                    {timeLabel(slot.start, salon.timeZone)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
    </section>
  );
}

async function Done({
  salon,
  service,
  staffId,
  startsAt,
}: {
  salon: BookingSalon;
  service: BookingService;
  staffId?: string;
  startsAt: string;
}) {
  const t = await getTranslations("booking");
  const locale = await getLocale();
  const start = Temporal.Instant.from(startsAt);
  const staff = salon.staff.find((s) => s.id === staffId);
  const values = {
    date: longDate(localDate(start, salon.timeZone), locale),
    time: timeLabel(start, salon.timeZone),
  };
  return (
    <section className="booking-done" aria-labelledby="reservado">
      <div className="done-tooth" aria-hidden="true" />
      <h1 id="reservado">{t("doneTitle")}</h1>
      <p className="done-service">{service.name}</p>
      <p>{staff ? t("doneText", { ...values, staff: staff.name }) : t("doneTextAny", values)}</p>
      {salon.address ? <p>{salon.address}</p> : null}
      {salon.phone ? (
        <p>
          <a href={`tel:${salon.phone}`}>{salon.phone}</a>
        </p>
      ) : null}
      <p className="hint">{t("doneScreenshot")}</p>
      <p>
        <Link href={hrefFor(salon, {})}>{t("doneAgain")}</Link>
      </p>
    </section>
  );
}
