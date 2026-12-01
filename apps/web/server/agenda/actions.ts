"use server";

import {
  attendanceSchema,
  cancelAppointmentSchema,
  manualAppointmentSchema,
  moveAppointmentSchema,
  Temporal,
} from "@cortame/core";
import { getLocale } from "next-intl/server";
import { after } from "next/server";
import { redirect } from "@/i18n/navigation";
import { localDate } from "../../components/booking/format";
import { requirePanelSession } from "../auth/guard";
import { sendAppointmentEmail } from "../email/appointment-emails";
import { getSalonAccess } from "../salons/queries";

/**
 * Citas desde la agenda (RF-21, RF-28). Se valida con Zod (RNF-20) y se llama a Postgres
 * con la sesión de la persona: allí se comprueba el permiso (app.can_manage_agenda) y la
 * restricción de exclusión impide el solape (RF-22). Sin datos personales en errores.
 */

export type ManualField = "name" | "phone" | "email" | "contact";

export type ManualState =
  | { status: "idle" }
  | { status: "invalid"; fields: ManualField[] }
  | { status: "taken" | "forbidden" | "error" };

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/** Traduce los códigos de error de las funciones de la agenda. */
function failure(code: string | undefined): "taken" | "forbidden" | "error" {
  if (code === "23P01") return "taken";
  if (code === "42501") return "forbidden";
  return "error";
}

function agendaDay(salonId: string, staffId: string, day: Temporal.PlainDate, aviso: string) {
  return {
    pathname: `/panel/salones/${salonId}/agenda`,
    query: { dia: day.toString(), profesional: staffId, aviso },
  };
}

export async function createAppointment(
  _prev: ManualState,
  formData: FormData,
): Promise<ManualState> {
  const session = await requirePanelSession();
  const parsed = manualAppointmentSchema.safeParse({
    salonId: text(formData, "salonId"),
    serviceId: text(formData, "serviceId"),
    staffId: text(formData, "staffId"),
    startsAt: text(formData, "startsAt"),
    name: text(formData, "name"),
    phone: text(formData, "phone"),
    email: text(formData, "email"),
    walkIn: formData.get("walkIn") ?? undefined,
  });
  if (!parsed.success) {
    const fields = new Set<ManualField>();
    for (const issue of parsed.error.issues) {
      const key = issue.path[0];
      if (key === "name" || key === "phone" || key === "email" || key === "contact")
        fields.add(key);
    }
    // Zod no llega a comprobar el contacto si falla otro campo: se avisa igualmente.
    if (text(formData, "phone").trim() === "" && text(formData, "email").trim() === "") {
      fields.add("contact");
    }
    return fields.size === 0 ? { status: "error" } : { status: "invalid", fields: [...fields] };
  }
  const input = parsed.data;
  const salon = await getSalonAccess(session, input.salonId);
  if (!salon) return { status: "error" };

  const { error } = await session.supabase.rpc("create_manual_appointment", {
    p_salon_id: input.salonId,
    p_service_id: input.serviceId,
    p_staff_id: input.staffId,
    p_starts_at: input.startsAt,
    p_client_name: input.name,
    ...(input.phone ? { p_client_phone: input.phone } : {}),
    ...(input.email ? { p_client_email: input.email } : {}),
    p_walk_in: input.walkIn === "on",
  });
  if (error) return { status: failure(error.code) };

  const day = localDate(Temporal.Instant.from(input.startsAt), salon.timeZone);
  return redirect({
    href: agendaDay(salon.id, input.staffId, day, "creada"),
    locale: await getLocale(),
  });
}

export async function moveAppointment(formData: FormData): Promise<void> {
  const session = await requirePanelSession();
  const locale = await getLocale();
  const parsed = moveAppointmentSchema.safeParse({
    salonId: text(formData, "salonId"),
    appointmentId: text(formData, "appointmentId"),
    staffId: text(formData, "staffId"),
    startsAt: text(formData, "startsAt"),
  });
  if (!parsed.success) return redirect({ href: "/panel", locale });
  const { salonId, appointmentId, staffId, startsAt } = parsed.data;
  const detail = `/panel/salones/${salonId}/agenda/cita/${appointmentId}`;

  const { error } = await session.supabase.rpc("move_appointment", {
    p_appointment_id: appointmentId,
    p_staff_id: staffId,
    p_starts_at: startsAt,
  });
  if (error) {
    const reason = failure(error.code);
    return redirect({
      href: {
        pathname: `${detail}/mover`,
        query: { profesional: staffId, aviso: reason === "taken" ? "ocupado" : reason },
      },
      locale,
    });
  }
  return redirect({ href: { pathname: detail, query: { aviso: "movida" } }, locale });
}

export async function cancelAgendaAppointment(formData: FormData): Promise<void> {
  const session = await requirePanelSession();
  const locale = await getLocale();
  const parsed = cancelAppointmentSchema.safeParse({
    salonId: text(formData, "salonId"),
    appointmentId: text(formData, "appointmentId"),
  });
  if (!parsed.success) return redirect({ href: "/panel", locale });
  const { salonId, appointmentId } = parsed.data;
  const detail = `/panel/salones/${salonId}/agenda/cita/${appointmentId}`;

  const { error } = await session.supabase.rpc("cancel_appointment", {
    p_appointment_id: appointmentId,
  });
  if (error) {
    return redirect({ href: { pathname: detail, query: { aviso: failure(error.code) } }, locale });
  }
  // Si el cliente dio su email, le llega la cancelación con el .ics (RF-34).
  after(() => sendAppointmentEmail("cancelled", appointmentId, null));
  return redirect({ href: { pathname: detail, query: { aviso: "cancelada" } }, locale });
}

/** Avisos de asistencia (?aviso=…) en la ficha de la cita y en el inicio del salón. */
const ATTENDANCE_NOTICES = { arrived: "llegada", no_show: "noVino", undo: "deshecho" } as const;

/** Ha llegado, no ha venido o deshacer (RF-26). Postgres comprueba el permiso y la hora. */
export async function setAttendance(formData: FormData): Promise<void> {
  const session = await requirePanelSession();
  const locale = await getLocale();
  const parsed = attendanceSchema.safeParse({
    salonId: text(formData, "salonId"),
    appointmentId: text(formData, "appointmentId"),
    action: text(formData, "action"),
    back: text(formData, "back"),
  });
  if (!parsed.success) return redirect({ href: "/panel", locale });
  const { salonId, appointmentId, action, back } = parsed.data;
  const pathname =
    back === "hoy"
      ? `/panel/salones/${salonId}`
      : `/panel/salones/${salonId}/agenda/cita/${appointmentId}`;

  const { error } = await session.supabase.rpc("set_appointment_attendance", {
    p_appointment_id: appointmentId,
    p_action: action,
  });
  const aviso = error
    ? error.code === "42501"
      ? "forbidden"
      : "error"
    : ATTENDANCE_NOTICES[action];
  return redirect({ href: { pathname, query: { aviso } }, locale });
}
