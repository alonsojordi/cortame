import { Temporal } from "@cortame/core";
import { getTranslations } from "next-intl/server";
import { timeLabel } from "@/components/booking/format";
import { SubmitButton } from "@/components/submit-button";
import { clearBusy, setBusyUntil } from "@/server/agenda/busy-actions";
import type { AgendaStaff } from "@/server/agenda/queries";

/**
 * «Ocupado hasta…» (ADR 0047): quien atiende a alguien sin cita marca hasta qué hora. Ese
 * tramo no se ofrece a los clientes y caduca solo. Si ya está marcado, se enseña la hora y
 * «Quitar». Cada formulario funciona también sin JavaScript.
 */
export async function BusyControl({
  salonId,
  timeZone,
  staff,
  busy,
}: {
  salonId: string;
  timeZone: string;
  /** Profesionales que esta persona puede marcar (todos, o solo ella). */
  staff: AgendaStaff[];
  /** Quién está ocupado ahora y hasta cuándo. */
  busy: Map<string, Temporal.Instant>;
}) {
  const t = await getTranslations("today");
  const now = Temporal.Now.instant();
  const several = staff.length > 1;
  const busyStaff = staff.filter((s) => busy.has(s.id));
  const free = staff.filter((s) => !busy.has(s.id));
  // Hora sugerida: media hora más, redondeada a 5 minutos.
  const rounded = now.add({ minutes: 30 }).round({ smallestUnit: "minute", roundingIncrement: 5 });
  const suggestion = timeLabel(rounded, timeZone);

  return (
    <div className="busy">
      {busyStaff.map((s) => (
        <form key={s.id} action={clearBusy} className="busy-now">
          <input type="hidden" name="salonId" value={salonId} />
          <input type="hidden" name="staffId" value={s.id} />
          <p>
            {t("busyNow", { time: timeLabel(busy.get(s.id) as Temporal.Instant, timeZone) })}
            {several ? ` · ${s.name}` : ""}
          </p>
          <SubmitButton
            label={t("busyClear")}
            pendingLabel={t("busySaving")}
            className="button-secondary"
          />
        </form>
      ))}
      {free.length > 0 ? (
        <details className="busy-set">
          <summary className="button-secondary">{t("busy")}</summary>
          <form action={setBusyUntil} className="busy-form">
            <input type="hidden" name="salonId" value={salonId} />
            {several ? (
              <div className="field">
                <label htmlFor="busy-staff">{t("busyStaff")}</label>
                <select id="busy-staff" name="staffId" required>
                  {free.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <input type="hidden" name="staffId" value={free[0]?.id} />
            )}
            <div className="field">
              <label htmlFor="busy-until">{t("busyUntil")}</label>
              <input
                id="busy-until"
                name="until"
                type="time"
                step={300}
                defaultValue={suggestion}
                required
              />
            </div>
            <SubmitButton
              label={t("busySave")}
              pendingLabel={t("busySaving")}
              className="button-secondary"
            />
          </form>
        </details>
      ) : null}
    </div>
  );
}
