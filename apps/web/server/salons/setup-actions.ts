"use server";

import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { requirePanelSession } from "../auth/guard";
import { getSalonAccess, uuidSchema } from "./queries";
import { markSetupStep, type SetupStep } from "./setup";

async function mark(salonIdRaw: unknown, step: SetupStep): Promise<string | null> {
  const session = await requirePanelSession();
  const salonId = uuidSchema.safeParse(salonIdRaw);
  if (!salonId.success) return null;
  const salon = await getSalonAccess(session, salonId.data);
  if (!salon || salon.role !== "owner") return null;
  await markSetupStep(session.supabase, salon.id, step);
  return salon.id;
}

/** Se copió el enlace de reservas: cuenta como «compartido» (RF-47). */
export async function markShared(salonId: string): Promise<void> {
  await mark(salonId, "shared");
}

/** «Trabajo solo»: el paso del equipo queda hecho sin apuntar a nadie (RF-47). */
export async function markWorksAlone(formData: FormData): Promise<void> {
  const salonId = await mark(formData.get("salonId"), "solo");
  redirect({ href: salonId ? `/panel/salones/${salonId}` : "/panel", locale: await getLocale() });
}

/** El propietario cierra la lista de primeros pasos (RF-47). */
export async function dismissSetup(formData: FormData): Promise<void> {
  const salonId = await mark(formData.get("salonId"), "dismiss");
  redirect({ href: salonId ? `/panel/salones/${salonId}` : "/panel", locale: await getLocale() });
}
