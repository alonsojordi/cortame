import type { Temporal } from "@cortame/core";

/** Hora local del salón en formato 24 h ("10:45"), como en las pantallas de turno. */
export function timeLabel(instant: Temporal.Instant, timeZone: string): string {
  return instant.toZonedDateTimeISO(timeZone).toPlainTime().toString({ smallestUnit: "minute" });
}

export function localDate(instant: Temporal.Instant, timeZone: string): Temporal.PlainDate {
  return instant.toZonedDateTimeISO(timeZone).toPlainDate();
}

/** "jueves, 3 de diciembre" en el idioma de la persona. */
export function longDate(date: Temporal.PlainDate, locale: string): string {
  return date.toLocaleString(locale, { weekday: "long", day: "numeric", month: "long" });
}

export function shortWeekday(date: Temporal.PlainDate, locale: string): string {
  return date.toLocaleString(locale, { weekday: "short" });
}

/** Precio en euros; sin decimales cuando son euros enteros ("18 €", "12,50 €"). */
export function priceLabel(cents: number, locale: string): string {
  const whole = cents % 100 === 0;
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}
