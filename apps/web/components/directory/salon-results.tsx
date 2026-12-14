import { ANY_STAFF, Temporal } from "@cortame/core";
import { getLocale, getTranslations } from "next-intl/server";
import { timeLabel } from "@/components/booking/format";
import { NumericText } from "@/components/numeric-text";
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
    return date.toLocaleString(locale, { weekday: "short", day: "numeric" });
  }

  return (
    <ul className="salon-results">
      {salons.map((salon) => {
        const slot = salon.quick?.slots[0];
        const zone = salon.quick?.timeZone ?? "UTC";
        const first = slot
          ? {
              day: dayLabel(slot.date, zone),
              time: timeLabel(slot.startsAt, zone),
              date: slot.date.toString(),
              startsAt: slot.startsAt.toString(),
            }
          : null;
        return (
          <li key={salon.slug} className="salon-result">
            <div className="salon-row">
              <div className="salon-text">
                <a className="salon-name" href={bookingPath(locale, salon.slug)}>
                  {salon.name}
                </a>
                {salon.address ? (
                  <span className="salon-address">
                    <NumericText text={salon.address} />
                  </span>
                ) : null}
                {salon.quick ? (
                  first ? (
                    <span className="salon-first">
                      {t("firstSlot", { day: first.day })}{" "}
                      <span className="salon-time">{first.time}</span>
                    </span>
                  ) : (
                    <span className="salon-first">{t("noSlots")}</span>
                  )
                ) : null}
              </div>
              <a
                className="button-secondary salon-book"
                aria-label={`${t("book")}: ${salon.name}`}
                href={
                  first
                    ? bookingPath(locale, salon.slug, {
                        servicio: salon.quick?.service.id,
                        profesional: ANY_STAFF,
                        dia: first.date,
                        hora: first.startsAt,
                      })
                    : bookingPath(locale, salon.slug)
                }
              >
                {t("book")}
              </a>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
