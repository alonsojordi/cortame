"use server";

import { getLocale, getTranslations } from "next-intl/server";
import { z } from "zod";
import { localDate, timeLabel } from "@/components/booking/format";
import { requirePanelSession } from "../auth/guard";
import { getSalonAccess } from "../salons/queries";
import { HISTORY_PAGE } from "./history";
import { getClientHistoryPage } from "./queries";

export interface HistoryRowView {
  id: string;
  time: string;
  day: string;
  service: string;
  status: string;
  openLabel: string;
  href: string;
}

const inputSchema = z.object({
  salonId: z.uuid(),
  clientId: z.uuid(),
  cursor: z.string().max(100),
});

/**
 * Siguiente página del historial de un cliente (RF-24), de 20 en 20. Valida la entrada, comprueba
 * que la persona es del salón y devuelve las filas ya con el texto en el idioma de la interfaz.
 */
export async function loadClientHistory(
  salonId: string,
  clientId: string,
  cursor: string,
): Promise<{ rows: HistoryRowView[]; next: string | null } | null> {
  const input = inputSchema.safeParse({ salonId, clientId, cursor });
  if (!input.success) return null;
  const session = await requirePanelSession();
  const salon = await getSalonAccess(session, input.data.salonId);
  if (!salon) return null;
  const page = await getClientHistoryPage(
    session,
    salon.id,
    input.data.clientId,
    input.data.cursor,
    HISTORY_PAGE,
  );
  if (!page) return null;
  const [t, locale] = await Promise.all([getTranslations("clients"), getLocale()]);
  return {
    next: page.next,
    rows: page.rows.map((a) => ({
      id: a.id,
      time: timeLabel(a.startsAt, salon.timeZone),
      day: `${localDate(a.startsAt, salon.timeZone).toLocaleString(locale, {
        day: "numeric",
        month: "long",
        year: "numeric",
      })} · ${a.serviceName}`,
      service: a.serviceName,
      status: `${t(`status.${a.status}`)}${a.staffName ? ` · ${t("with", { staff: a.staffName })}` : ""}`,
      openLabel: t("openAppointment"),
      href: `/panel/salones/${salon.id}/agenda/cita/${a.id}`,
    })),
  };
}
