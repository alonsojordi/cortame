"use server";

import { staffColorSchema, staffSchema } from "@cortame/core";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { redirect } from "@/i18n/navigation";
import { requirePanelSession } from "../auth/guard";
import { uuidSchema } from "../salons/queries";

export type StaffError = "name" | "limit" | "generic";

export interface StaffFormValues {
  name: string;
  active: boolean;
  /** Color en la agenda: número de la paleta, como texto del formulario. */
  color: string;
  /** Servicios marcados y su ajuste, por id de servicio. */
  services: Record<string, string>;
}

export interface StaffFormState {
  errors: StaffError[];
  values: StaffFormValues | null;
}

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function readValues(formData: FormData): StaffFormValues {
  const services: Record<string, string> = {};
  for (const id of formData.getAll("service")) {
    if (typeof id === "string") services[id] = text(formData, `extra-${id}`) || "0";
  }
  return {
    name: text(formData, "name"),
    active: formData.get("active") === "on",
    color: text(formData, "color"),
    services,
  };
}

/**
 * Crear o editar un profesional con los servicios que hace (RF-11).
 * Valida con staffSchema (RNF-20); public.save_staff aplica la RLS (solo owner con aal2).
 */
export async function saveStaff(
  _prev: StaffFormState,
  formData: FormData,
): Promise<StaffFormState> {
  const session = await requirePanelSession();
  const values = readValues(formData);
  const ids = z.object({ salonId: uuidSchema, staffId: uuidSchema.optional() }).safeParse({
    salonId: text(formData, "salonId"),
    staffId: text(formData, "staffId") || undefined,
  });
  if (!ids.success) return { errors: ["generic"], values };

  const parsed = staffSchema.safeParse({
    name: values.name,
    active: values.active,
    services: Object.entries(values.services).map(([serviceId, extraMinutes]) => ({
      serviceId,
      extraMinutes,
    })),
  });
  if (!parsed.success) {
    const nameError = parsed.error.issues.some((issue) => issue.path[0] === "name");
    return { errors: [nameError ? "name" : "generic"], values };
  }

  const color = staffColorSchema.safeParse(values.color);
  if (!color.success) return { errors: ["generic"], values };

  const { data: savedId, error } = await session.supabase.rpc("save_staff", {
    p_salon_id: ids.data.salonId,
    p_staff_id: ids.data.staffId,
    p_name: parsed.data.name,
    p_active: parsed.data.active,
    p_services: parsed.data.services.map((s) => ({
      service_id: s.serviceId,
      extra_minutes: s.extraMinutes,
    })),
  });
  if (error) {
    return { errors: [error.hint === "staff_limit" ? "limit" : "generic"], values };
  }

  const { error: colorError } = await session.supabase.rpc("save_staff_color", {
    p_salon_id: ids.data.salonId,
    p_staff_id: savedId ?? ids.data.staffId ?? "",
    p_color: color.data,
  });
  if (colorError) return { errors: ["generic"], values };

  redirect({
    href: `/panel/salones/${ids.data.salonId}/equipo?guardado=1`,
    locale: await getLocale(),
  });
  return { errors: [], values: null };
}
