"use server";

import { bookingWindowSchema, closureSchema, timeOffInterval, timeOffSchema } from "@cortame/core";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { redirect } from "@/i18n/navigation";
import { requirePanelSession } from "../auth/guard";
import { getSalonAccess, uuidSchema } from "../salons/queries";
import { markSetupStep } from "../salons/setup";
import {
  parseWeekForm,
  readWeekForm,
  toRpcHours,
  type WeekErrors,
  type WeekFormValues,
} from "./week-form";

export interface WeekFormState {
  errors: WeekErrors;
  generic: boolean;
  values: WeekFormValues | null;
}

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

/**
 * Guarda el horario semanal del salón (RF-05). Valida con weeklyHoursSchema (RNF-20);
 * public.save_salon_hours comprueba el permiso (solo owner con MFA) y aplica la RLS.
 */
export async function saveSalonHours(
  _prev: WeekFormState,
  formData: FormData,
): Promise<WeekFormState> {
  const session = await requirePanelSession();
  const values = readWeekForm(formData);
  const salonId = uuidSchema.safeParse(text(formData, "salonId"));
  if (!salonId.success) return { errors: {}, generic: true, values };

  const parsed = parseWeekForm(values);
  if (!parsed.ok) return { errors: parsed.errors, generic: false, values };

  const { error } = await session.supabase.rpc("save_salon_hours", {
    p_salon_id: salonId.data,
    p_hours: toRpcHours(parsed.hours),
  });
  if (error) return { errors: {}, generic: true, values };
  await markSetupStep(session.supabase, salonId.data, "hours");

  redirect({
    href: `/panel/salones/${salonId.data}/horario?guardado=horario`,
    locale: await getLocale(),
  });
  return { errors: {}, generic: false, values: null };
}

export type ClosureError = "startsOn" | "endsOn" | "order" | "tooLong" | "limit" | "generic";

export interface ClosureFormValues {
  startsOn: string;
  endsOn: string;
  name: string;
}

export interface ClosureFormState {
  error: ClosureError | null;
  values: ClosureFormValues | null;
}

/** Añade un día o varios de cierre (festivo, vacaciones) al salón (RF-05). */
export async function addClosure(
  _prev: ClosureFormState,
  formData: FormData,
): Promise<ClosureFormState> {
  const session = await requirePanelSession();
  const startsOn = text(formData, "startsOn");
  // "Hasta" vacío = un solo día.
  const values: ClosureFormValues = {
    startsOn,
    endsOn: text(formData, "endsOn") || startsOn,
    name: text(formData, "name"),
  };
  const salonId = uuidSchema.safeParse(text(formData, "salonId"));
  if (!salonId.success) return { error: "generic", values };

  const parsed = closureSchema.safeParse(values);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const error: ClosureError =
      issue?.message === "order" || issue?.message === "tooLong"
        ? issue.message
        : issue?.path[0] === "endsOn"
          ? "endsOn"
          : "startsOn";
    return { error, values };
  }

  const { error } = await session.supabase.from("salon_closures").insert({
    salon_id: salonId.data,
    starts_on: parsed.data.startsOn,
    ends_on: parsed.data.endsOn,
    name: parsed.data.name,
  });
  if (error) return { error: error.hint === "closure_limit" ? "limit" : "generic", values };

  redirect({
    href: `/panel/salones/${salonId.data}/horario?guardado=cierre`,
    locale: await getLocale(),
  });
  return { error: null, values: null };
}

/** Quita un día de cierre. La RLS impide borrar los de otro salón. */
export async function deleteClosure(formData: FormData): Promise<void> {
  const session = await requirePanelSession();
  const locale = await getLocale();
  const ids = z
    .object({ salonId: uuidSchema, closureId: uuidSchema })
    .safeParse({ salonId: formData.get("salonId"), closureId: formData.get("closureId") });
  if (!ids.success) return redirect({ href: "/panel", locale });

  await session.supabase
    .from("salon_closures")
    .delete()
    .eq("salon_id", ids.data.salonId)
    .eq("id", ids.data.closureId);

  redirect({ href: `/panel/salones/${ids.data.salonId}/horario?guardado=quitado`, locale });
}

/**
 * Antelación mínima y máxima de reserva (RF-36). Solo el propietario con MFA: la RLS de
 * `salons` lo exige y aquí se comprueba que la fila cambió de verdad.
 */
export async function saveBookingWindow(formData: FormData): Promise<void> {
  const session = await requirePanelSession();
  const locale = await getLocale();
  const salonId = uuidSchema.safeParse(text(formData, "salonId"));
  if (!salonId.success) return redirect({ href: "/panel", locale });
  const back = (query: string) =>
    redirect({ href: `/panel/salones/${salonId.data}/horario?${query}`, locale });

  const parsed = bookingWindowSchema.safeParse({
    minNoticeMinutes: text(formData, "minNoticeMinutes"),
    maxDaysAhead: text(formData, "maxDaysAhead"),
  });
  if (!parsed.success) return back("error=ventana");

  const { data, error } = await session.supabase
    .from("salons")
    .update({
      booking_min_notice_minutes: parsed.data.minNoticeMinutes,
      booking_max_days_ahead: parsed.data.maxDaysAhead,
    })
    .eq("id", salonId.data)
    .select("id");
  back(!error && (data?.length ?? 0) === 1 ? "guardado=ventana" : "error=ventana");
}

/**
 * Horario de un profesional (RF-12): el del salón o uno propio. Valida con
 * weeklyHoursSchema (RNF-20); public.save_staff_hours comprueba el permiso y aplica la RLS.
 */
export async function saveStaffHours(
  _prev: WeekFormState,
  formData: FormData,
): Promise<WeekFormState> {
  const session = await requirePanelSession();
  const values = readWeekForm(formData);
  const ids = z
    .object({ salonId: uuidSchema, staffId: uuidSchema })
    .safeParse({ salonId: text(formData, "salonId"), staffId: text(formData, "staffId") });
  if (!ids.success) return { errors: {}, generic: true, values };

  const custom = formData.get("custom") === "own";
  let hours: ReturnType<typeof toRpcHours> = [];
  if (custom) {
    const parsed = parseWeekForm(values);
    if (!parsed.ok) return { errors: parsed.errors, generic: false, values };
    hours = toRpcHours(parsed.hours);
  }

  const { error } = await session.supabase.rpc("save_staff_hours", {
    p_salon_id: ids.data.salonId,
    p_staff_id: ids.data.staffId,
    p_custom: custom,
    p_hours: hours,
  });
  if (error) return { errors: {}, generic: true, values };

  redirect({
    href: `/panel/salones/${ids.data.salonId}/equipo/${ids.data.staffId}/horario?guardado=horario`,
    locale: await getLocale(),
  });
  return { errors: {}, generic: false, values: null };
}

export type TimeOffError =
  "startsOn" | "endsOn" | "endsAt" | "order" | "tooLong" | "limit" | "generic";

export interface TimeOffFormValues {
  allDay: boolean;
  startsOn: string;
  endsOn: string;
  startsAt: string;
  endsAt: string;
}

export interface TimeOffFormState {
  error: TimeOffError | null;
  values: TimeOffFormValues | null;
}

/**
 * Apunta una ausencia o un bloqueo (RF-12). Las fechas y horas son del calendario del
 * salón; se guardan en UTC con Temporal (ADR 0008).
 */
export async function addTimeOff(
  _prev: TimeOffFormState,
  formData: FormData,
): Promise<TimeOffFormState> {
  const session = await requirePanelSession();
  const startsOn = text(formData, "startsOn");
  const values: TimeOffFormValues = {
    allDay: formData.get("allDay") === "on",
    startsOn,
    endsOn: text(formData, "endsOn") || startsOn,
    startsAt: text(formData, "startsAt"),
    endsAt: text(formData, "endsAt"),
  };
  const ids = z
    .object({ salonId: uuidSchema, staffId: uuidSchema })
    .safeParse({ salonId: text(formData, "salonId"), staffId: text(formData, "staffId") });
  if (!ids.success) return { error: "generic", values };
  // La zona horaria se lee de la base de datos, nunca del formulario.
  const salon = await getSalonAccess(session, ids.data.salonId);
  if (!salon) return { error: "generic", values };

  const parsed = timeOffSchema.safeParse(
    values.allDay
      ? { allDay: true, startsOn: values.startsOn, endsOn: values.endsOn }
      : {
          allDay: false,
          startsOn: values.startsOn,
          startsAt: values.startsAt,
          endsAt: values.endsAt,
        },
  );
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const error: TimeOffError =
      issue?.message === "order" || issue?.message === "tooLong"
        ? issue.message
        : issue?.path[0] === "endsOn"
          ? "endsOn"
          : issue?.path[0] === "startsAt" || issue?.path[0] === "endsAt"
            ? "endsAt"
            : "startsOn";
    return { error, values };
  }

  const interval = timeOffInterval(parsed.data, salon.timeZone);
  const { error } = await session.supabase.from("time_off").insert({
    salon_id: ids.data.salonId,
    staff_id: ids.data.staffId,
    during: `[${interval.start.toString()},${interval.end.toString()})`,
    all_day: parsed.data.allDay,
  });
  if (error) return { error: error.hint === "time_off_limit" ? "limit" : "generic", values };

  redirect({
    href: `/panel/salones/${ids.data.salonId}/equipo/${ids.data.staffId}/horario?guardado=ausencia`,
    locale: await getLocale(),
  });
  return { error: null, values: null };
}

/** Quita una ausencia. La RLS impide borrar las de otro salón. */
export async function deleteTimeOff(formData: FormData): Promise<void> {
  const session = await requirePanelSession();
  const locale = await getLocale();
  const ids = z
    .object({ salonId: uuidSchema, staffId: uuidSchema, timeOffId: uuidSchema })
    .safeParse({
      salonId: formData.get("salonId"),
      staffId: formData.get("staffId"),
      timeOffId: formData.get("timeOffId"),
    });
  if (!ids.success) return redirect({ href: "/panel", locale });

  await session.supabase
    .from("time_off")
    .delete()
    .eq("salon_id", ids.data.salonId)
    .eq("staff_id", ids.data.staffId)
    .eq("id", ids.data.timeOffId);

  redirect({
    href: `/panel/salones/${ids.data.salonId}/equipo/${ids.data.staffId}/horario?guardado=quitada`,
    locale,
  });
}
