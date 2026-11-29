"use server";

import { closureSchema } from "@cortame/core";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { redirect } from "@/i18n/navigation";
import { requirePanelSession } from "../auth/guard";
import { uuidSchema } from "../salons/queries";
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
