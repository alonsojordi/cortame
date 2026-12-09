"use server";

import { busyUntilInstant, busyUntilSchema, Temporal } from "@cortame/core";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { redirect } from "@/i18n/navigation";
import { requirePanelSession } from "../auth/guard";
import { getSalonAccess } from "../salons/queries";

/**
 * «Ocupado hasta» (ADR 0046): el profesional atiende a alguien sin cita y pide que no se
 * reserve encima hasta una hora. Se valida con Zod; la zona horaria sale de la base de
 * datos, nunca del formulario. Quien decide el permiso es Postgres (app.can_manage_agenda).
 */

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function home(salonId: string, aviso: string) {
  return { pathname: `/panel/salones/${salonId}`, query: { aviso } };
}

export async function setBusyUntil(formData: FormData): Promise<void> {
  const session = await requirePanelSession();
  const locale = await getLocale();
  const parsed = busyUntilSchema.safeParse({
    salonId: text(formData, "salonId"),
    staffId: text(formData, "staffId"),
    until: text(formData, "until"),
  });
  if (!parsed.success) {
    const salonId = z.string().uuid().safeParse(text(formData, "salonId"));
    return redirect({
      href: salonId.success ? home(salonId.data, "busyInvalid") : "/panel",
      locale,
    });
  }
  const { salonId, staffId, until } = parsed.data;
  const salon = await getSalonAccess(session, salonId);
  if (!salon) return redirect({ href: "/panel", locale });

  // El profesional tiene que ser de este salón (la hora local sale del salón).
  const member = await session.supabase
    .from("staff")
    .select("id")
    .eq("id", staffId)
    .eq("salon_id", salonId)
    .maybeSingle();
  if (!member.data) return redirect({ href: "/panel", locale });

  const end = busyUntilInstant(until, Temporal.Now.instant(), salon.timeZone);
  if (!end.ok) return redirect({ href: home(salonId, "busyInvalid"), locale });

  const { error } = await session.supabase.rpc("set_busy_until", {
    p_staff_id: staffId,
    p_until: end.instant.toString(),
  });
  const aviso = error ? (error.code === "42501" ? "forbidden" : "busyInvalid") : "busySaved";
  return redirect({ href: home(salonId, aviso), locale });
}

export async function clearBusy(formData: FormData): Promise<void> {
  const session = await requirePanelSession();
  const locale = await getLocale();
  const ids = z
    .object({ salonId: z.string().uuid(), staffId: z.string().uuid() })
    .safeParse({ salonId: text(formData, "salonId"), staffId: text(formData, "staffId") });
  if (!ids.success) return redirect({ href: "/panel", locale });
  // El profesional tiene que ser de este salón (la hora local sale del salón).
  const member = await session.supabase
    .from("staff")
    .select("id")
    .eq("id", ids.data.staffId)
    .eq("salon_id", ids.data.salonId)
    .maybeSingle();
  if (!member.data) return redirect({ href: "/panel", locale });

  const { error } = await session.supabase.rpc("clear_busy", { p_staff_id: ids.data.staffId });
  const aviso = error ? (error.code === "42501" ? "forbidden" : "error") : "busyCleared";
  return redirect({ href: home(ids.data.salonId, aviso), locale });
}
