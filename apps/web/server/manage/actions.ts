"use server";

import { manageTokenSchema, rescheduleRequestSchema, Temporal } from "@cortame/core";
import { getLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { clientIp } from "../booking/ip";
import { MANAGE_LIMITS } from "../booking/limits";
import { getAvailability, getBookingSalon } from "../booking/queries";
import { bookingSecret, hmacHex } from "../booking/secret";
import { sendAppointmentEmail } from "../email/appointment-emails";
import { notifyAppointment } from "../push/send";
import { createSupabaseAdminClient } from "../supabase/admin";
import { forgetAppointments } from "./my-appointments";
import { managePath } from "./paths";
import { getManagedAppointment } from "./queries";
import { hashManageToken } from "./token";

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/** Un formulario con el token roto no viene de la página: se vuelve al inicio. */
function homePath(locale: string): string {
  return locale === "es" ? "/" : `/${locale}`;
}

/** Tope de cambios por IP. Sin secreto o sin base de datos, no se deja seguir. */
async function withinLimit(): Promise<boolean> {
  const secret = bookingSecret();
  const supabase = createSupabaseAdminClient();
  if (!secret || !supabase) return false;
  const { data, error } = await supabase.rpc("hit_rate_limit", {
    p_key: `manage:ip:${hmacHex(secret, await clientIp())}`,
    p_limit: MANAGE_LIMITS.perIp.limit,
    p_window_seconds: MANAGE_LIMITS.perIp.windowSeconds,
  });
  return error === null && data === true;
}

/**
 * Cancelar desde el enlace (RF-35). La antelación mínima la comprueba Postgres; aquí solo se
 * traduce el resultado en un aviso para la página. Sin datos personales en errores ni logs.
 */
export async function cancelAppointment(formData: FormData): Promise<void> {
  const locale = await getLocale();
  const token = text(formData, "token");
  if (!manageTokenSchema.safeParse(token).success) redirect(homePath(locale));

  const supabase = createSupabaseAdminClient();
  if (!supabase || !(await withinLimit())) {
    redirect(managePath(locale, token, "", { aviso: "error" }));
  }

  // La antelación es la del salón (RF-36): se lee en el servidor, no viene del formulario.
  const current = await getManagedAppointment(token);
  if (!current) redirect(managePath(locale, token, "", { aviso: "error" }));

  const { data, error } = await supabase
    .rpc("cancel_appointment_by_token", {
      p_token_hash: hashManageToken(token),
      p_min_notice_minutes: current.salon.noticeMinutes,
    })
    .maybeSingle();
  if (!error && data) {
    const appointmentId = data.appointment_id;
    after(() => sendAppointmentEmail("cancelled", appointmentId, null));
    after(() => notifyAppointment("cancelled", appointmentId));
  }
  const aviso = !error ? "cancelada" : error.code === "22023" ? "tarde" : "error";
  redirect(managePath(locale, token, "", { aviso }));
}

/**
 * «Confirmo que voy» desde el enlace (RF-43, ADR 0055). Solo guarda cuándo confirmó. Sin datos
 * personales en errores ni logs; el límite por IP es el mismo que para cancelar o cambiar.
 */
export async function confirmAttendance(formData: FormData): Promise<void> {
  const locale = await getLocale();
  const token = text(formData, "token");
  if (!manageTokenSchema.safeParse(token).success) redirect(homePath(locale));

  const supabase = createSupabaseAdminClient();
  if (!supabase || !(await withinLimit())) {
    redirect(managePath(locale, token, "", { aviso: "error" }));
  }
  const { error } = await supabase.rpc("confirm_appointment_by_token", {
    p_token_hash: hashManageToken(token),
  });
  redirect(managePath(locale, token, "", error ? { aviso: "error" } : {}));
}

/**
 * Cambiar de día u hora desde el enlace (RF-35, RF-37). Mismo servicio y mismo profesional.
 * La hora se recalcula con datos frescos y, al final, Postgres impide el solape.
 */
export async function rescheduleAppointment(formData: FormData): Promise<void> {
  const locale = await getLocale();
  const parsed = rescheduleRequestSchema.safeParse({
    token: text(formData, "token"),
    startsAt: text(formData, "startsAt"),
  });
  if (!parsed.success) {
    const token = text(formData, "token");
    redirect(
      manageTokenSchema.safeParse(token).success
        ? managePath(locale, token, "", { aviso: "error" })
        : homePath(locale),
    );
  }
  const { token, startsAt } = parsed.data;

  const supabase = createSupabaseAdminClient();
  if (!supabase || !(await withinLimit())) {
    redirect(managePath(locale, token, "", { aviso: "error" }));
  }

  const appointment = await getManagedAppointment(token);
  if (!appointment) redirect(managePath(locale, token));
  if (appointment.state === "locked") redirect(managePath(locale, token, "", { aviso: "tarde" }));
  if (appointment.state !== "active" || appointment.isCombo) redirect(managePath(locale, token));

  const salon = await getBookingSalon(appointment.salon.slug);
  const service = salon?.services.find((s) => s.id === appointment.serviceId);
  if (!salon || !service) redirect(managePath(locale, token, "", { aviso: "error" }));

  const start = Temporal.Instant.from(startsAt);
  const day = start.toZonedDateTimeISO(salon.timeZone).toPlainDate();
  const occupied = () =>
    redirect(managePath(locale, token, "/cambiar", { dia: day.toString(), aviso: "ocupado" }));

  const days = await getAvailability(salon, service, appointment.staffId, day, day, {
    ignoreAppointmentId: appointment.id,
  });
  const free = days
    .flatMap((d) => d.slots)
    .some((s) => s.start.epochNanoseconds === start.epochNanoseconds);
  if (!free) occupied();

  const { error } = await supabase.rpc("reschedule_appointment_by_token", {
    p_token_hash: hashManageToken(token),
    p_staff_ids: [appointment.staffId],
    p_starts_at: start.toString(),
    p_min_notice_minutes: appointment.salon.noticeMinutes,
  });
  if (!error) after(() => sendAppointmentEmail("changed", appointment.id, token));
  if (error?.code === "23P01") occupied();
  if (error) {
    redirect(managePath(locale, token, "", { aviso: error.code === "22023" ? "tarde" : "error" }));
  }
  redirect(managePath(locale, token, "", { aviso: "cambiada" }));
}

/** «Quitar las citas de este dispositivo» (ADR 0031): borra solo la lista, no cancela nada. */
export async function forgetMyAppointments(): Promise<void> {
  await forgetAppointments();
  const locale = await getLocale();
  redirect(locale === "es" ? "/mis-citas" : `/${locale}/mis-citas`);
}
