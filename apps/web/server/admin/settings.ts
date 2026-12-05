import "server-only";
import { createSupabaseServerClient } from "../supabase/server";
import { announcesWhatsappRemindersFromProcess } from "../env/whatsapp";

export interface PlatformSettings {
  whatsappReminders: boolean;
}

/**
 * Ajustes de la plataforma (ADR 0030). Se leen de la base de datos; si falla o no hay fila,
 * se usa la variable de entorno que había antes (WHATSAPP_REMINDERS) como valor de reserva.
 */
export async function getPlatformSettings(): Promise<PlatformSettings> {
  const fallback: PlatformSettings = { whatsappReminders: announcesWhatsappRemindersFromProcess() };
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("get_platform_settings");
    const row = data?.[0];
    if (error || !row) return fallback;
    return { whatsappReminders: row.whatsapp_reminders };
  } catch {
    return fallback;
  }
}
