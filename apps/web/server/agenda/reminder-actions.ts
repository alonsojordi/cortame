"use server";

import { reminderSchema } from "@cortame/core";
import { isLocale } from "@cortame/i18n";
import { getLocale, getTranslations } from "next-intl/server";
import { redirect as externalRedirect } from "next/navigation";
import { localDate, longDate, timeLabel } from "../../components/booking/format";
import { redirect } from "@/i18n/navigation";
import { requirePanelSession } from "../auth/guard";
import { serverEnv } from "../env";
import { newManageToken } from "../manage/token";
import { managePath } from "../manage/paths";
import { getSalonAccess } from "../salons/queries";
import { messageLinks } from "./delay";
import { getAgendaAppointment } from "./queries";

/**
 * Recordar una cita por WhatsApp a mano (RF-46, ADR 0049). El servidor crea un enlace de gestión
 * nuevo, guarda solo su hash (Postgres comprueba el permiso y que la cita siga activa) y lleva a
 * WhatsApp («clic para chatear») con el texto ya escrito en el idioma del salón. El mensaje lo
 * envía el propio salón desde su móvil: Cortame no envía nada. Sin datos personales en errores.
 */
export async function remindByWhatsApp(formData: FormData): Promise<void> {
  const session = await requirePanelSession();
  const locale = await getLocale();
  const parsed = reminderSchema.safeParse({
    salonId: formData.get("salonId"),
    appointmentId: formData.get("appointmentId"),
  });
  if (!parsed.success) return redirect({ href: "/panel", locale });
  const { salonId, appointmentId } = parsed.data;
  const home = (aviso?: string) => ({
    pathname: `/panel/salones/${salonId}`,
    ...(aviso ? { query: { aviso } } : {}),
  });

  const salon = await getSalonAccess(session, salonId);
  if (!salon) return redirect({ href: "/panel", locale });
  const appointment = await getAgendaAppointment(session, salon.id, appointmentId);
  if (!appointment || appointment.clientPhone === "") {
    return redirect({ href: home("reminderError"), locale });
  }

  // El enlace de antes (el del email) deja de valer: este es el nuevo y no se vuelve a ver.
  const { token, hash } = newManageToken();
  const { error } = await session.supabase.rpc("mark_appointment_reminded", {
    p_appointment_id: appointmentId,
    p_token_hash: hash,
  });
  if (error) {
    const aviso = error.code === "42501" ? "reminderForbidden" : "reminderError";
    return redirect({ href: home(aviso), locale });
  }

  const msgLocale = isLocale(salon.defaultLocale) ? salon.defaultLocale : "es";
  const t = await getTranslations({ locale: msgLocale, namespace: "reminders" });
  const text = t("message", {
    client: appointment.clientName,
    salon: salon.name,
    day: longDate(localDate(appointment.start, salon.timeZone), msgLocale),
    time: timeLabel(appointment.start, salon.timeZone),
    service: appointment.serviceName,
    staff: appointment.staffName,
    link: `${serverEnv().SITE_URL}${managePath(msgLocale, token)}`,
  });
  return externalRedirect(messageLinks(appointment.clientPhone, text).whatsapp);
}
