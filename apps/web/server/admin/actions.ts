"use server";

import { revalidatePath } from "next/cache";
import { platformSettingsSchema } from "@cortame/core";
import { createSupabaseAdminClient } from "../supabase/admin";
import { requirePlatformAdmin } from "./guard";

export type SaveSettingsState = "idle" | "saved" | "error";

/**
 * Guarda los ajustes de la plataforma (ADR 0030). Primero comprueba al administrador
 * (sesión, correo, MFA: ADR 0006) y valida la entrada en el servidor; después escribe con
 * la clave secreta, porque solo service_role puede ejecutar set_platform_settings.
 */
export async function savePlatformSettings(
  _prev: SaveSettingsState,
  formData: FormData,
): Promise<SaveSettingsState> {
  await requirePlatformAdmin();
  const parsed = platformSettingsSchema.safeParse({
    whatsappReminders: formData.get("whatsappReminders"),
  });
  if (!parsed.success) return "error";
  const admin = createSupabaseAdminClient();
  if (!admin) return "error";
  const { error } = await admin.rpc("set_platform_settings", {
    p_whatsapp_reminders: parsed.data.whatsappReminders === "on",
  });
  if (error) return "error";
  revalidatePath("/", "layout");
  return "saved";
}
