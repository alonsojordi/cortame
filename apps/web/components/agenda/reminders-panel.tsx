import { getTranslations } from "next-intl/server";
import { timeLabel } from "@/components/booking/format";
import { SubmitButton } from "@/components/submit-button";
import { remindByWhatsApp } from "@/server/agenda/reminder-actions";
import type { ReminderRow } from "@/server/agenda/reminders";

/**
 * «Recordar las citas de mañana» (RF-46): las citas de mañana con móvil, cada una con un botón
 * que abre WhatsApp con el recordatorio ya escrito. Después la fila queda como «Recordado».
 */
export async function RemindersPanel({
  salonId,
  timeZone,
  rows,
}: {
  salonId: string;
  timeZone: string;
  rows: ReminderRow[];
}) {
  if (rows.length === 0) return null;
  const t = await getTranslations("reminders");
  return (
    <section className="stack" aria-labelledby="recordar">
      <h2 id="recordar">{t("title")}</h2>
      <ul className="reminder-list">
        {rows.map((row) => (
          <li key={row.id} className="reminder-row">
            <p className="reminder-text">
              <span className="numeric">{timeLabel(row.start, timeZone)}</span>{" "}
              <strong>{row.clientName}</strong>
              <span className="hint">
                {" "}
                {row.serviceName} · {t("with", { staff: row.staffName })}
              </span>
            </p>
            {row.reminded ? (
              <p className="reminder-done" data-testid="reminded">
                {row.confirmed ? t("confirmedByClient") : t("reminded")}
              </p>
            ) : (
              <form action={remindByWhatsApp}>
                <input type="hidden" name="salonId" value={salonId} />
                <input type="hidden" name="appointmentId" value={row.id} />
                <SubmitButton
                  label={t("button")}
                  pendingLabel={t("sending")}
                  className="button-secondary"
                  ariaLabel={t("buttonFor", { name: row.clientName })}
                />
              </form>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
