"use server";

import { SALON_KINDS, SERVICE_TEMPLATES, serviceSchema } from "@cortame/core";
import { getLocale, getTranslations } from "next-intl/server";
import { DEFAULT_LOCALE, isLocale } from "@cortame/i18n";
import { z } from "zod";
import { redirect } from "@/i18n/navigation";
import { requirePanelSession } from "../auth/guard";
import { getSalonAccess, uuidSchema } from "../salons/queries";
import { countUpcomingAppointments } from "./queries";

export type ServiceField = "name" | "category" | "price" | "phases";
export type ServiceError = ServiceField | "priceFrom" | "generic";

export interface ServiceFormValues {
  name: string;
  category: string;
  price: string;
  priceFrom: boolean;
  bufferMinutes: string;
  onlineBookable: boolean;
  active: boolean;
  phases: { kind: string; durationMinutes: string }[];
}

export interface ServiceFormState {
  errors: ServiceError[];
  values: ServiceFormValues | null;
}

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function readValues(formData: FormData): ServiceFormValues {
  const kinds = formData.getAll("phaseKind").map(String);
  const durations = formData.getAll("phaseDuration").map(String);
  return {
    name: text(formData, "name"),
    category: text(formData, "category"),
    price: text(formData, "price"),
    priceFrom: formData.get("priceFrom") === "on",
    bufferMinutes: text(formData, "bufferMinutes"),
    onlineBookable: formData.get("onlineBookable") === "on",
    active: formData.get("active") === "on",
    phases: kinds.map((kind, i) => ({ kind, durationMinutes: durations[i] ?? "" })),
  };
}

/**
 * Crear o editar un servicio con sus fases (RF-10, RF-13, RF-14, RF-16).
 * Valida con serviceSchema (RNF-20); public.save_service repite las reglas y aplica la RLS
 * (solo owner con aal2).
 */
export async function saveService(
  _prev: ServiceFormState,
  formData: FormData,
): Promise<ServiceFormState> {
  const session = await requirePanelSession();
  const salonId = text(formData, "salonId");
  const serviceIdRaw = text(formData, "serviceId");
  const values = readValues(formData);

  const ids = z
    .object({ salonId: uuidSchema, serviceId: uuidSchema.optional() })
    .safeParse({ salonId, serviceId: serviceIdRaw || undefined });
  if (!ids.success) return { errors: ["generic"], values };

  const parsed = serviceSchema.safeParse(values);
  if (!parsed.success) {
    const errors = new Set<ServiceError>();
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0]);
      if (field === "price" && issue.message === "priceFrom") errors.add("priceFrom");
      else if (
        field === "name" ||
        field === "category" ||
        field === "price" ||
        field === "phases"
      ) {
        errors.add(field);
      } else errors.add("generic");
    }
    return { errors: [...errors], values };
  }

  const service = parsed.data;
  const { error } = await session.supabase.rpc("save_service", {
    p_salon_id: ids.data.salonId,
    p_service_id: ids.data.serviceId,
    p_name: service.name,
    p_category: service.category ?? undefined,
    p_price_cents: service.price ?? undefined,
    p_price_from: service.priceFrom,
    p_buffer_minutes: service.bufferMinutes,
    p_online_bookable: service.onlineBookable,
    p_active: service.active,
    p_phases: service.phases.map((p) => ({ kind: p.kind, duration_minutes: p.durationMinutes })),
  });
  if (error) {
    return { errors: [error.code === "22023" ? "phases" : "generic"], values };
  }

  redirect({
    href: `/panel/salones/${ids.data.salonId}/servicios?guardado=1`,
    locale: await getLocale(),
  });
  return { errors: [], values: null };
}

/**
 * Plantilla inicial de servicios (RF-03). Solo si el salón aún no tiene servicios, para no
 * duplicar nada si se pulsa dos veces. Los nombres se guardan en el idioma del salón.
 */
export async function applyServiceTemplate(formData: FormData): Promise<void> {
  const session = await requirePanelSession();
  const input = z
    .object({ salonId: uuidSchema, kind: z.enum(SALON_KINDS) })
    .safeParse({ salonId: formData.get("salonId"), kind: formData.get("kind") });
  const locale = await getLocale();
  if (!input.success) return redirect({ href: "/panel", locale });

  const { salonId, kind } = input.data;
  const salon = await getSalonAccess(session, salonId);
  if (!salon || salon.role !== "owner") return redirect({ href: "/panel", locale });

  const { count } = await session.supabase
    .from("services")
    .select("id", { count: "exact", head: true })
    .eq("salon_id", salonId);

  if (count === 0) {
    const t = await getTranslations({
      locale: isLocale(salon.defaultLocale) ? salon.defaultLocale : DEFAULT_LOCALE,
      namespace: "templates",
    });
    for (const template of SERVICE_TEMPLATES[kind]) {
      const { error } = await session.supabase.rpc("save_service", {
        p_salon_id: salonId,
        p_name: t(`services.${template.key}`),
        p_category: t(`categories.${template.category}`),
        p_price_cents: template.priceCents,
        p_price_from: template.priceFrom,
        p_buffer_minutes: template.bufferMinutes,
        p_online_bookable: true,
        p_active: true,
        p_phases: template.phases.map((p) => ({
          kind: p.kind,
          duration_minutes: p.durationMinutes,
        })),
      });
      if (error) break;
    }
  }

  redirect({ href: `/panel/salones/${salonId}/servicios?plantilla=1`, locale });
}

/**
 * Eliminar un servicio (RF-10). Si ya tiene citas, public.delete_service lo desactiva en vez
 * de borrarlo, para no perder el historial ni los informes. Solo owner con MFA (RLS).
 */
export async function deleteService(formData: FormData): Promise<void> {
  const session = await requirePanelSession();
  const locale = await getLocale();
  const input = z
    .object({ salonId: uuidSchema, serviceId: uuidSchema })
    .safeParse({ salonId: formData.get("salonId"), serviceId: formData.get("serviceId") });
  if (!input.success) return redirect({ href: "/panel", locale });

  const { salonId, serviceId } = input.data;
  // Con citas reservadas no se elimina: se ofrece desactivarlo (ver la pantalla de eliminar).
  if ((await countUpcomingAppointments(session, salonId, serviceId)) > 0) {
    return redirect({ href: `/panel/salones/${salonId}/servicios/${serviceId}/eliminar`, locale });
  }
  const { data, error } = await session.supabase.rpc("delete_service", {
    p_salon_id: salonId,
    p_service_id: serviceId,
  });
  const result = error ? "error" : data === "archived" ? "oculto" : "eliminado";
  redirect({ href: `/panel/salones/${salonId}/servicios?${result}=1`, locale });
}

/**
 * Desactivar un servicio (RF-10): deja de ofrecerse, también en la reserva online, pero las
 * citas ya reservadas se mantienen. Solo owner con MFA (RLS).
 */
export async function deactivateService(formData: FormData): Promise<void> {
  const session = await requirePanelSession();
  const locale = await getLocale();
  const input = z
    .object({ salonId: uuidSchema, serviceId: uuidSchema })
    .safeParse({ salonId: formData.get("salonId"), serviceId: formData.get("serviceId") });
  if (!input.success) return redirect({ href: "/panel", locale });

  const { salonId, serviceId } = input.data;
  const { data, error } = await session.supabase
    .from("services")
    .update({ active: false, online_bookable: false })
    .eq("salon_id", salonId)
    .eq("id", serviceId)
    .select("id");
  const done = !error && (data?.length ?? 0) > 0;
  redirect({
    href: `/panel/salones/${salonId}/servicios?${done ? "desactivado" : "error"}=1`,
    locale,
  });
}
