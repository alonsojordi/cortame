"use server";

import {
  attendanceSchema,
  cancelAppointmentSchema,
  cancelSeriesSchema,
  manualAppointmentSchema,
  moveAppointmentSchema,
  seriesOccurrences,
  seriesRuleSchema,
  Temporal,
} from "@cortame/core";
import { getLocale } from "next-intl/server";
import { after } from "next/server";
import { redirect } from "@/i18n/navigation";
import { localDate } from "../../components/booking/format";
import { requirePanelSession } from "../auth/guard";
import { getAgendaBookingSalon, getAvailability } from "../booking/queries";
import { sendAppointmentEmail } from "../email/appointment-emails";
import { getSalonAccess } from "../salons/queries";

/**
 * Citas desde la agenda (RF-21, RF-28). Se valida con Zod (RNF-20) y se llama a Postgres
 * con la sesión de la persona: allí se comprueba el permiso (app.can_manage_agenda) y la
 * restricción de exclusión impide el solape (RF-22). Sin datos personales en errores.
 */

export type ManualField = "name" | "phone" | "email" | "contact" | "repeat";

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

  // Repetir cada N semanas (RF-29): el mismo formulario crea una serie de citas.
  if (text(formData, "repeatEvery") !== "") {
    const rule = seriesRuleSchema.safeParse({
      everyWeeks: text(formData, "repeatEvery"),
      count: text(formData, "repeatCount"),
      until: text(formData, "repeatUntil"),
    });
    if (!rule.success) return { status: "invalid", fields: ["repeat"] };
    return createSeries(session, salon, input, rule.data);
  }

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

type Session = Awaited<ReturnType<typeof requirePanelSession>>;

/**
 * Serie de citas (RF-29). Las fechas se calculan a la misma hora local del salón; las que no
 * están libres (cerrado, ausencia, otra cita) no se fuerzan: se listan para elegir otra hora.
 * Después Postgres vuelve a comprobar cada una con la restricción de exclusión (RF-22).
 */
async function createSeries(
  session: Session,
  salon: NonNullable<Awaited<ReturnType<typeof getSalonAccess>>>,
  input: {
    salonId: string;
    serviceId: string;
    staffId: string;
    startsAt: string;
    name: string;
    phone?: string | undefined;
    email?: string | undefined;
  },
  rule: { everyWeeks: number; count?: number | undefined; until?: string | undefined },
): Promise<ManualState> {
  const booking = await getAgendaBookingSalon(input.salonId);
  const service = booking?.services.find((s) => s.id === input.serviceId);
  if (!booking || !service) return { status: "error" };

  const occurrences = seriesOccurrences({
    first: Temporal.Instant.from(input.startsAt),
    timeZone: salon.timeZone,
    everyWeeks: rule.everyWeeks,
    count: rule.count,
    until: rule.until,
  });
  const firstDay = localDate(occurrences[0] ?? Temporal.Now.instant(), salon.timeZone);
  const lastDay = localDate(occurrences.at(-1) ?? Temporal.Now.instant(), salon.timeZone);
  const free = new Set(
    (
      await getAvailability(booking, service, input.staffId, firstDay, lastDay, {
        minLeadMinutes: 0,
        maxDaysAhead: 400,
      })
    )
      .flatMap((d) => d.slots)
      .map((slot) => slot.start.epochNanoseconds.toString()),
  );
  const fits = occurrences.filter((i) => free.has(i.epochNanoseconds.toString()));
  const conflicts = occurrences.filter((i) => !free.has(i.epochNanoseconds.toString()));
  const locale = await getLocale();

  if (fits.length === 0) {
    return redirect({
      href: {
        pathname: `/panel/salones/${input.salonId}/agenda/nueva`,
        query: { servicio: input.serviceId, profesional: input.staffId, aviso: "serieVacia" },
      },
      locale,
    });
  }

  const { data, error } = await session.supabase.rpc("create_appointment_series", {
    p_salon_id: input.salonId,
    p_service_id: input.serviceId,
    p_staff_id: input.staffId,
    p_starts_at: fits.map(String),
    p_every_weeks: rule.everyWeeks,
    p_client_name: input.name,
    ...(input.phone ? { p_client_phone: input.phone } : {}),
    ...(input.email ? { p_client_email: input.email } : {}),
  });
  if (error || !data) return { status: failure(error?.code) };

  const seriesId = data.find((row) => row.series_id)?.series_id;
  const created = data.filter((row) => row.appointment_id);
  const clashed = [
    ...conflicts.map(String),
    ...data
      .filter((row) => !row.appointment_id)
      .map((row) => Temporal.Instant.from(row.starts_at).toString()),
  ].sort();
  for (const row of created) {
    after(() => sendAppointmentEmail("confirmed", row.appointment_id, null));
  }
  if (!seriesId) {
    return redirect({
      href: {
        pathname: `/panel/salones/${input.salonId}/agenda/nueva`,
        query: { servicio: input.serviceId, profesional: input.staffId, aviso: "serieVacia" },
      },
      locale,
    });
  }
  return redirect({
    href: {
      pathname: `/panel/salones/${input.salonId}/agenda/serie/${seriesId}`,
      query: { aviso: "creada", ...(clashed.length > 0 ? { c: clashed.join(",") } : {}) },
    },
    locale,
  });
}

/** Cancelar las citas futuras de una serie (RF-29); cada cliente con email recibe su aviso. */
export async function cancelSeries(formData: FormData): Promise<void> {
  const session = await requirePanelSession();
  const locale = await getLocale();
  const parsed = cancelSeriesSchema.safeParse({
    salonId: text(formData, "salonId"),
    seriesId: text(formData, "seriesId"),
  });
  if (!parsed.success) return redirect({ href: "/panel", locale });
  const { salonId, seriesId } = parsed.data;
  const page = `/panel/salones/${salonId}/agenda/serie/${seriesId}`;

  const { data, error } = await session.supabase.rpc("cancel_appointment_series", {
    p_series_id: seriesId,
  });
  if (error) {
    return redirect({ href: { pathname: page, query: { aviso: failure(error.code) } }, locale });
  }
  for (const row of data ?? []) {
    after(() => sendAppointmentEmail("cancelled", row.appointment_id, null));
  }
  return redirect({ href: { pathname: page, query: { aviso: "cancelada" } }, locale });
}
