import "server-only";
import { isTestModeFromProcess } from "../env/test-mode";
import { createSupabaseAdminClient } from "../supabase/admin";
import type { createSupabaseServerClient } from "../supabase/server";
import { isDemoEnabledFromProcess, type DemoRole } from "./config";
import { parseDemoDirectory, type DemoDirectory } from "./directory";

type SupabaseServerClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

/**
 * La demo de la base de datos, si la web la permite (ADR 0012). Usa la clave secreta solo en
 * el servidor: public.demo_directory no la puede llamar nadie más. null si no hay demo.
 */
export async function getDemoDirectory(): Promise<DemoDirectory | null> {
  if (!isDemoEnabledFromProcess()) return null;
  const admin = createSupabaseAdminClient();
  if (!admin) return null;
  const { data, error } = await admin.rpc("demo_directory");
  if (error) return null;
  return parseDemoDirectory(data);
}

export type DemoStatus = "available" | "webOff" | "noKey" | "notLoaded";

/**
 * Por qué se ofrece o no la demo en /entrar, para la administración (ADR 0012). Así, si en la
 * web de prueba no aparecen las entradas por rol, se ve enseguida qué falta.
 */
export async function getDemoStatus(): Promise<DemoStatus> {
  if (!isTestModeFromProcess()) return "webOff";
  if (!createSupabaseAdminClient()) return "noKey";
  return (await getDemoDirectory()) ? "available" : "notLoaded";
}

/** ¿La sesión es de una cuenta demo? La base de datos responde null sin su modo prueba. */
export async function demoRoleOf(supabase: SupabaseServerClient): Promise<DemoRole | null> {
  if (!isDemoEnabledFromProcess()) return null;
  const { data, error } = await supabase.rpc("demo_account_kind");
  if (error) return null;
  return data === "manager" || data === "admin" ? data : null;
}

/** ¿La página pública es de un salón demo? Para avisar de que todo se comparte. */
export async function isDemoSalon(salonId: string): Promise<boolean> {
  if (!isDemoEnabledFromProcess()) return false;
  const admin = createSupabaseAdminClient();
  if (!admin) return false;
  const { data, error } = await admin.rpc("is_demo_salon", { p_salon_id: salonId });
  return !error && data === true;
}

/** Ids de los salones demo, para la administración demo. */
export async function getDemoSalonIds(): Promise<string[] | null> {
  const admin = createSupabaseAdminClient();
  if (!admin) return null;
  const { data, error } = await admin.rpc("demo_salon_ids");
  if (error) return null;
  return (data ?? []).filter((id): id is string => typeof id === "string");
}
