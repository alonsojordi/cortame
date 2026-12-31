import { hrefFor } from "./pasos";
import { ANY_STAFF, Temporal } from "@cortame/core";

import { getTranslations } from "next-intl/server";

import { NumericText } from "@/components/numeric-text";
import { localDate, timeLabel } from "@/components/booking/format";

import { DAYS_SHOWN } from "@/components/booking/time-picker";
import { Link } from "@/i18n/navigation";

import { isDemoSalon } from "@/server/demo/queries";
import { openState } from "@/components/booking/open-state";
import { SalonMark } from "@/components/salon/salon-mark";

import { InfoTip } from "@/components/info-tip";
import { getAvailability, type BookingSalon, type BookingService } from "@/server/booking/queries";
import { type SalonHighlights } from "@/server/booking/highlights";

export async function SalonHeader({ salon }: { salon: BookingSalon }) {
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

export async function SalonHero({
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
export async function soonestFor(salon: BookingSalon, service: BookingService) {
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
export async function SoonestBar({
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
