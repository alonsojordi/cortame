import { describeNotice, type Weekday } from "@cortame/core";
import { getTranslations } from "next-intl/server";
import type { BookingSalon } from "@/server/booking/queries";
import { mediaUrl } from "@/server/share/media";

const WEEKDAYS: Weekday[] = [1, 2, 3, 4, 5, 6, 7];

/** Foto de portada del salón, si la ha subido. Va con su texto alternativo. */
export function SalonCover({ salon }: { salon: BookingSalon }) {
  if (!salon.cover) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className="salon-cover"
      src={mediaUrl(salon.slug, "cover", salon.cover.path)}
      alt={salon.cover.alt}
      width={1600}
      height={800}
    />
  );
}

/** Enlace a Instagram y a un mapa (sin mapa incrustado: la persona decide si sale de aquí). */
export async function SalonLinks({ salon }: { salon: BookingSalon }) {
  const t = await getTranslations("salonPage");
  if (!salon.instagram && !salon.address) return null;
  return (
    <ul className="salon-links">
      {salon.instagram ? (
        <li>
          <a
            href={`https://www.instagram.com/${encodeURIComponent(salon.instagram)}/`}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t("instagramLabel", { salon: salon.name, user: salon.instagram })}
          >
            {t("instagram")}
          </a>
        </li>
      ) : null}
      {salon.address ? (
        <li>
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(salon.address)}`}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t("mapLabel", { salon: salon.name })}
          >
            {t("map")}
          </a>
        </li>
      ) : null}
    </ul>
  );
}

/** Horario semanal del salón. */
export async function SalonHoursList({ salon }: { salon: BookingSalon }) {
  const t = await getTranslations("salonPage");
  if (salon.salonHours.length === 0) return null;
  return (
    <section className="salon-info" aria-labelledby="salon-hours-title">
      <h2 id="salon-hours-title">{t("hoursTitle")}</h2>
      <dl className="week-summary">
        {WEEKDAYS.map((weekday) => {
          const ranges = salon.salonHours
            .filter((r) => r.weekday === weekday)
            .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
          return (
            <div key={weekday}>
              <dt>{t(`weekdays.${weekday}`)}</dt>
              <dd className="numeric">
                {ranges.length === 0
                  ? t("closed")
                  : ranges.map((r) => `${r.startsAt}–${r.endsAt}`).join(" · ")}
              </dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}

/**
 * Política de cancelación (RF-3C): el texto del salón, si lo ha escrito, y siempre la regla
 * que aplica el sistema (hasta la antelación mínima de @cortame/core).
 */
export async function CancellationPolicy({ salon }: { salon: BookingSalon }) {
  const t = await getTranslations("salonPage");
  const notice = describeNotice(salon.minNoticeMinutes);
  return (
    <section className="salon-info" aria-labelledby="salon-policy-title">
      <h2 id="salon-policy-title">{t("policyTitle")}</h2>
      {salon.cancellationPolicy ? <p className="policy-text">{salon.cancellationPolicy}</p> : null}
      <p className="hint">
        {notice.unit === "none"
          ? t("policyAutoNone")
          : notice.unit === "days"
            ? t("policyAutoDays", { days: notice.value })
            : notice.unit === "hours"
              ? t("policyAutoHours", { hours: notice.value })
              : t("policyAuto", { minutes: notice.value })}
      </p>
    </section>
  );
}
