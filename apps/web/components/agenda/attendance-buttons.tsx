import type { AttendanceAction } from "@cortame/core";
import { getTranslations } from "next-intl/server";
import { SubmitButton } from "@/components/submit-button";
import { setAttendance } from "@/server/agenda/actions";

const STYLE: Record<AttendanceAction, string> = {
  arrived: "button-primary",
  no_show: "button-secondary button-danger",
  undo: "button-secondary",
};

/**
 * Botones grandes de la cita de ahora (RF-26, "modo silla"): ha llegado, no ha venido o
 * deshacer. Cada uno es un formulario propio, así funcionan también sin JavaScript.
 */
export async function AttendanceButtons({
  salonId,
  appointmentId,
  actions,
  back,
  primary = true,
}: {
  salonId: string;
  appointmentId: string;
  actions: AttendanceAction[];
  back: "hoy" | "cita";
  /** Una pantalla tiene un solo botón principal: si ya hay otro, «Ha llegado» va sin relleno. */
  primary?: boolean;
}) {
  if (actions.length === 0) return null;
  const t = await getTranslations("attendance");
  return (
    <div className="attendance-actions">
      {actions.map((action) => (
        <form key={action} action={setAttendance}>
          <input type="hidden" name="salonId" value={salonId} />
          <input type="hidden" name="appointmentId" value={appointmentId} />
          <input type="hidden" name="action" value={action} />
          <input type="hidden" name="back" value={back} />
          <SubmitButton
            label={t(`actions.${action}`)}
            pendingLabel={t("saving")}
            className={action === "arrived" && !primary ? "button-secondary" : STYLE[action]}
          />
        </form>
      ))}
    </div>
  );
}
