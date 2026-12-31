import { dayCells, type DaySlots, type Temporal, type WeeklyRange } from "@cortame/core";
import { getLocale, getTranslations } from "next-intl/server";
import { longDate, shortWeekday, timeLabel } from "@/components/booking/format";
import { hourGrid } from "@/components/booking/hour-grid";
import { Link } from "@/i18n/navigation";

export { DAYS_SHOWN } from "@/components/booking/day-window";

/** Con estas horas libres o menos, el día se marca como "quedan pocas". */
const FEW_FREE = 3;

export type PickerHref = { pathname: string; query: Record<string, string> };

/**
 * Elegir día y hora (RF-32), con el diseño B3 que eligió Jordi: arriba el hueco más
 * próximo, después los días con cuántas horas libres quedan y, para el día elegido, una
 * rejilla por horas (libre en amarillo, ocupado en gris) partida en mañana y tarde. La
 * usan la reserva, el cambio de hora desde el enlace de gestión y la agenda del salón;
 * cada una decide adónde lleva cada día y cada hora.
 */
export async function TimePicker({
  timeZone,
  salonHours,
  days,
  day,
  hrefFor,
  notBefore,
  today: todayProp,
  more,
}: {
  /** Hoy en la zona del salón; sin él, el primer día de la tira (la tira empieza hoy). */
  today?: Temporal.PlainDate;
  /** Primer día de las dos semanas anteriores y siguientes, si las hay (RF-36). */
  more?: { previous: Temporal.PlainDate | null; next: Temporal.PlainDate | null };
  timeZone: string;
  salonHours: WeeklyRange[];
  days: DaySlots[];
  /** Primera hora que se enseña (ahora más la antelación mínima); sin ella se ven todas. */
  notBefore?: Temporal.Instant;
  /** Día elegido en la dirección (AAAA-MM-DD), si lo hay. */
  day?: string;
  hrefFor: (query: { dia: string; hora?: string }) => PickerHref;
}) {
  const t = await getTranslations("booking");
  const locale = await getLocale();
  const today = todayProp ?? days[0]?.date;
  // En la tanda de días siguientes no se ofrece «el hueco más próximo»: ya se vio en la primera.
  const later = more?.previous != null;
  const selected =
    days.find((d) => d.date.toString() === day) ?? days.find((d) => d.slots.length > 0) ?? days[0];
  const firstFree = days.find((d) => d.slots.length > 0);
  const soonest = firstFree?.slots[0];

  if (!today || (!later && (!firstFree || !soonest))) return <p>{t("noSlotsAtAll")}</p>;

  const name = (d: DaySlots) => dayName(d, today, locale, t("today"), t("tomorrow"));

  return (
    <>
      {firstFree && soonest && !later ? (
        <Link
          className="soonest"
          href={hrefFor({ dia: firstFree.date.toString(), hora: soonest.start.toString() })}
        >
          <span>
            <span className="soonest-label">{t("soonest")}</span>
            <strong className="soonest-time">
              {t("soonestWhen", { day: name(firstFree), time: timeLabel(soonest.start, timeZone) })}
            </strong>
          </span>
          <span className="soonest-action" aria-hidden="true">
            {t("choose")}
          </span>
        </Link>
      ) : null}

      <h2 className="picker-heading">{t("otherDay")}</h2>
      <nav aria-label={t("days")}>
        <ul className="day-strip">
          {days.map((d) => {
            const closed = dayCells(d.date, salonHours, timeZone, []).length === 0;
            const free = d.slots.length;
            return (
              <li key={d.date.toString()}>
                <Link
                  className="day"
                  data-empty={free === 0 ? "true" : undefined}
                  data-few={free > 0 && free <= FEW_FREE ? "true" : undefined}
                  aria-current={d === selected ? "date" : undefined}
                  href={hrefFor({ dia: d.date.toString() })}
                >
                  <span>{name(d)}</span>
                  <span className="numeric">{d.date.day}</span>
                  <span className="day-free">
                    {free > 0 ? t("freeCount", { count: free }) : closed ? t("closed") : t("full")}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      {more && (more.previous || more.next) ? (
        <p className="day-more">
          {more.previous ? (
            <Link className="button-secondary" href={hrefFor({ dia: more.previous.toString() })}>
              {t("earlierDays")}
            </Link>
          ) : null}
          {more.next ? (
            <Link className="button-secondary" href={hrefFor({ dia: more.next.toString() })}>
              {t("moreDays")}
            </Link>
          ) : null}
        </p>
      ) : null}
      {selected ? (
        <DayTimes
          timeZone={timeZone}
          salonHours={salonHours}
          day={selected}
          notBefore={notBefore}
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
  notBefore,
}: {
  timeZone: string;
  salonHours: WeeklyRange[];
  day: DaySlots;
  notBefore?: Temporal.Instant;
  firstFree?: DaySlots;
  hrefFor: (query: { dia: string; hora?: string }) => PickerHref;
}) {
  const t = await getTranslations("booking");
  const locale = await getLocale();
  const parts = hourGrid(
    dayCells(day.date, salonHours, timeZone, day.slots),
    day.slots,
    timeZone,
    notBefore,
  );

  return (
    <section className="day-times" aria-labelledby="dia-elegido">
      <h2 id="dia-elegido">{longDate(day.date, locale)}</h2>
      {day.slots.length === 0 ? (
        <>
          <p>{t("noSlotsDay")}</p>
          {firstFree ? (
            <p>
              <Link className="button-secondary" href={hrefFor({ dia: firstFree.date.toString() })}>
                {t("firstFreeDay")}
              </Link>
            </p>
          ) : null}
        </>
      ) : (
        <>
          {parts.length > 1 ? (
            <nav className="day-parts" aria-label={t("dayParts")}>
              {parts.map((part) => (
                <a key={part.part} href={`#franja-${part.part}`}>
                  {t(part.part)}
                  <small> · {t("freeCount", { count: part.free })}</small>
                </a>
              ))}
            </nav>
          ) : null}
          <p className="grid-legend">
            <span>
              <i className="swatch" data-free="true" aria-hidden="true" />
              {t("legendFree")}
            </span>
            <span>
              <i className="swatch" aria-hidden="true" />
              {t("legendBusy")}
            </span>
          </p>
          {parts.map((part) => (
            <div key={part.part} className="time-group" id={`franja-${part.part}`}>
              <h3>
                {t(part.part)} <small>· {t("freeCount", { count: part.free })}</small>
              </h3>
              <div className="times hour-grid">
                {part.rows.map((row) => (
                  <div key={row.hour} className="hour-row">
                    {row.cells.map((cell) =>
                      cell.free ? (
                        <Link
                          key={cell.column}
                          className="time"
                          data-col={cell.column}
                          href={hrefFor({ dia: day.date.toString(), hora: cell.start.toString() })}
                        >
                          {timeLabel(cell.start, timeZone)}
                        </Link>
                      ) : (
                        <span
                          key={cell.column}
                          className="time-busy hour hour-busy"
                          data-col={cell.column}
                          aria-hidden="true"
                        >
                          {timeLabel(cell.start, timeZone)}
                        </span>
                      ),
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </>
      )}
    </section>
  );
}
