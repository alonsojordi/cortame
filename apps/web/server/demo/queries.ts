import "server-only";
import { createSupabaseAdminClient } from "../supabase/admin";
import type { createSupabaseServerClient } from "../supabase/server";
import { isDemoEnabledFromProcess, type DemoRole } from "./config";

type SupabaseServerClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

/** ¿La sesión es de una cuenta demo? La base de datos responde null sin su modo prueba. */
export async function demoRoleOf(supabase: SupabaseServerClient): Promise<DemoRole | null> {
  if (!isDemoEnabledFromProcess()) return null;
  const { data, error } = await supabase.rpc("demo_account_kind");
  if (error) return null;
  return data === "manager" ? data : null;
}

/** ¿La página pública es de un salón demo? Para avisar de que todo se comparte. */
export async function isDemoSalon(salonId: string): Promise<boolean> {
  if (!isDemoEnabledFromProcess()) return false;
  const admin = createSupabaseAdminClient();
  if (!admin) return false;
  const { data, error } = await admin.rpc("is_demo_salon", { p_salon_id: salonId });
  return !error && data === true;
}
