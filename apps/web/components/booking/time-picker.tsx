import { dayComb, Temporal, type DaySlots, type WeeklyRange } from "@cortame/core";
import { getLocale, getTranslations } from "next-intl/server";
import { Comb } from "@/components/booking/comb";
import { longDate, shortWeekday, timeLabel } from "@/components/booking/format";
import { Link } from "@/i18n/navigation";

/** Días que enseña la tira de días: dos semanas. */
export const DAYS_SHOWN = 14;

/** Las horas antes de esta van en "mañana" y las demás en "tarde". */
const AFTERNOON_FROM = Temporal.PlainTime.from("14:00");

export type PickerHref = { pathname: string; query: Record<string, string> };

/**
 * Tira de días, peine del día y horas libres (RF-32). La usan la reserva y el cambio de
 * hora desde el enlace de gestión; cada una decide adónde lleva cada día y cada hora.
 */
export async function TimePicker({
  timeZone,
  salonHours,
  days,
  day,
  hrefFor,
}: {
  timeZone: string;
  salonHours: WeeklyRange[];
  days: DaySlots[];
  /** Día elegido en la dirección (AAAA-MM-DD), si lo hay. */
  day?: string;
  hrefFor: (query: { dia: string; hora?: string }) => PickerHref;
}) {
  const t = await getTranslations("booking");
  const locale = await getLocale();
  const today = days[0]?.date;
  const selected =
    days.find((d) => d.date.toString() === day) ?? days.find((d) => d.slots.length > 0) ?? days[0];
  const firstFree = days.find((d) => d.slots.length > 0);

  if (!firstFree || !today) return <p>{t("noSlotsAtAll")}</p>;

  return (
    <>
      <nav aria-label={t("days")}>
        <ul className="day-strip">
          {days.map((d) => (
            <li key={d.date.toString()}>
              <Link
                className="day"
                data-empty={d.slots.length === 0 ? "true" : undefined}
                aria-current={d === selected ? "date" : undefined}
                href={hrefFor({ dia: d.date.toString() })}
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
          timeZone={timeZone}
          salonHours={salonHours}
          day={selected}
          firstFree={firstFree}
          hrefFor={hrefFor}
        />
      ) : null}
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
  timeZone,
  salonHours,
  day,
  firstFree,
  hrefFor,
}: {
  timeZone: string;
  salonHours: WeeklyRange[];
  day: DaySlots;
  firstFree: DaySlots;
  hrefFor: (query: { dia: string; hora?: string }) => PickerHref;
}) {
  const t = await getTranslations("booking");
  const locale = await getLocale();
  const comb = dayComb(day.date, salonHours, timeZone, day.slots);
  const isMorning = (s: DaySlots["slots"][number]) =>
    Temporal.PlainTime.compare(s.start.toZonedDateTimeISO(timeZone).toPlainTime(), AFTERNOON_FROM) <
    0;
  const groups = [
    { label: t("morning"), slots: day.slots.filter(isMorning) },
    { label: t("afternoon"), slots: day.slots.filter((s) => !isMorning(s)) },
  ].filter((g) => g.slots.length > 0);

  return (
    <section className="day-times" aria-labelledby="dia-elegido">
      <h2 id="dia-elegido">{longDate(day.date, locale)}</h2>
      {comb.length > 0 ? (
        <Comb
          teeth={comb.map((tooth) => ({
            free: tooth.free,
            label: timeLabel(tooth.start, timeZone),
          }))}
          label={t("comb", { free: comb.filter((c) => c.free).length, total: comb.length })}
        />
      ) : null}
      {day.slots.length === 0 ? (
        <>
          <p>{t("noSlotsDay")}</p>
          <p>
            <Link className="button-secondary" href={hrefFor({ dia: firstFree.date.toString() })}>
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
                    href={hrefFor({ dia: day.date.toString(), hora: slot.start.toString() })}
                  >
                    {timeLabel(slot.start, timeZone)}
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
