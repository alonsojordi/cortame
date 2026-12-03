import { ANY_STAFF, Temporal } from "@cortame/core";
import { getLocale, getTranslations } from "next-intl/server";
import { longDate, timeLabel } from "@/components/booking/format";
import { bookingPath } from "@/server/booking/paths";
import type { SalonWithSlots } from "@/server/directory/quick-slots";

/**
 * Lista de salones con vista rápida de huecos (RF-3D, RF-31): cada salón enseña sus próximas
 * horas libres y cada hora lleva directa al paso de datos de la reserva, sin cuenta (RF-33).
 * Todo se pinta en el servidor: sin JavaScript también funciona.
 */
export async function SalonResults({ salons }: { salons: readonly SalonWithSlots[] }) {
  const [t, tBooking, locale] = await Promise.all([
    getTranslations("directory"),
    getTranslations("booking"),
    getLocale(),
  ]);
  const now = Temporal.Now.instant();

  function dayLabel(date: Temporal.PlainDate, timeZone: string): string {
    const today = now.toZonedDateTimeISO(timeZone).toPlainDate();
    if (date.equals(today)) return tBooking("today");
    if (date.equals(today.add({ days: 1 }))) return tBooking("tomorrow");
    return longDate(date, locale);
  }

  return (
    <ul className="salon-results">
      {salons.map((salon) => (
        <li key={salon.slug} className="salon-result">
          <a className="choice" href={bookingPath(locale, salon.slug)}>
            <span className="choice-name">{salon.name}</span>
            {salon.address ? <span>{salon.address}</span> : null}
          </a>
          {salon.quick ? (
            salon.quick.slots.length > 0 ? (
              <div className="salon-slots">
                <p className="hint">{t("slotsFor", { service: salon.quick.service.name })}</p>
                <ul className="slot-chips">
                  {salon.quick.slots.map((slot) => {
                    const day = dayLabel(slot.date, salon.quick?.timeZone ?? "UTC");
                    const time = timeLabel(slot.startsAt, salon.quick?.timeZone ?? "UTC");
                    return (
                      <li key={slot.startsAt.toString()}>
                        <a
                          className="hour"
                          aria-label={t("bookSlot", { salon: salon.name, day, time })}
                          href={bookingPath(locale, salon.slug, {
                            servicio: salon.quick?.service.id,
                            profesional: ANY_STAFF,
                            dia: slot.date.toString(),
                            hora: slot.startsAt.toString(),
                          })}
                        >
                          {day} {time}
                        </a>
                      </li>
                    );
                  })}
                  <li>
                    <a className="slot-more" href={bookingPath(locale, salon.slug)}>
                      {t("moreSlots")}
                    </a>
                  </li>
                </ul>
              </div>
            ) : (
              <p className="hint salon-slots">{t("noSlots")}</p>
            )
          ) : null}
        </li>
      ))}
    </ul>
  );
}
