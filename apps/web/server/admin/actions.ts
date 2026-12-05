"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createSupabaseAdminClient } from "../supabase/admin";
import { requirePlatformAdmin } from "./guard";

const settingsSchema = z.object({ whatsappReminders: z.enum(["on", "off"]) });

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
  const parsed = settingsSchema.safeParse({ whatsappReminders: formData.get("whatsappReminders") });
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
