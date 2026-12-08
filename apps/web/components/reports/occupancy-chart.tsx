import { getLocale, getTranslations } from "next-intl/server";
import { occupancyPercent } from "@cortame/core";
import { formatNumber } from "@cortame/i18n";

export interface OccupancyRow {
  id: string;
  name: string;
  bookedMinutes: number;
  availableMinutes: number;
  /** Minutos libres de hoy al domingo (RF-72). */
  freeRestMinutes?: number;
}

const BAR_WIDTH = 100;
const BAR_HEIGHT = 12;

/**
 * Ocupación por profesional (RF-72): barras en SVG propio, sin librerías ni recursos de
 * terceros. El dibujo no cuenta por sí solo: cada fila lleva escrito el porcentaje y las
 * horas, y los lectores de pantalla reciben una tabla equivalente (el dibujo se oculta
 * para ellos). La barra se distingue por su longitud y su borde, no solo por el color.
 */
export async function OccupancyChart({ rows }: { rows: OccupancyRow[] }) {
  const [t, locale] = await Promise.all([getTranslations("reports"), getLocale()]);
  const hoursValue = (minutes: number) => formatNumber(locale, Math.round(minutes / 6) / 10);
  const hours = (minutes: number) => t("hours", { value: hoursValue(minutes) });

  return (
    <figure className="chart">
      <div aria-hidden="true">
        <ul className="chart-rows">
          {rows.map((row) => {
            const percent = occupancyPercent(row.bookedMinutes, row.availableMinutes);
            return (
              <li key={row.id} className="chart-row">
                <span className="chart-name">{row.name}</span>
                <svg
                  className="chart-bar"
                  viewBox={`0 0 ${BAR_WIDTH} ${BAR_HEIGHT}`}
                  preserveAspectRatio="none"
                  focusable="false"
                >
                  <rect
                    className="chart-track"
                    x="0.5"
                    y="0.5"
                    width={BAR_WIDTH - 1}
                    height={BAR_HEIGHT - 1}
                  />
                  {percent ? (
                    <rect
                      className="chart-fill"
                      x="0"
                      y="0"
                      width={(percent * BAR_WIDTH) / 100}
                      height={BAR_HEIGHT}
                    />
                  ) : null}
                </svg>
                <span className="chart-figure numeric">
                  {percent === null
                    ? t("noHours")
                    : t("percent", { value: formatNumber(locale, percent) })}
                </span>
                <span className="chart-detail hint">
                  {t("ofHours", {
                    booked: hours(row.bookedMinutes),
                    available: hours(row.availableMinutes),
                  })}
                </span>
                {row.freeRestMinutes === undefined ? null : (
                  <span className="chart-detail hint">
                    {t("freeRest", {
                      hours: t("hours", { value: hoursValue(row.freeRestMinutes) }),
                    })}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      <div className="visually-hidden">
        <table>
          <caption>{t("occupancyTable")}</caption>
          <thead>
            <tr>
              <th scope="col">{t("colStaff")}</th>
              <th scope="col">{t("colBooked")}</th>
              <th scope="col">{t("colAvailable")}</th>
              <th scope="col">{t("colPercent")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const percent = occupancyPercent(row.bookedMinutes, row.availableMinutes);
              return (
                <tr key={row.id}>
                  <th scope="row">{row.name}</th>
                  <td>{hours(row.bookedMinutes)}</td>
                  <td>{hours(row.availableMinutes)}</td>
                  <td>
                    {percent === null
                      ? t("noHours")
                      : t("percent", { value: formatNumber(locale, percent) })}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
