import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@cortame/db";
import { serverEnv } from "../env";

/**
 * Cliente con la clave secreta de Supabase: se salta la RLS. Solo para código de servidor
 * que ya ha comprobado quién llama (administración, ADR 0006). Nunca en el navegador.
 * Devuelve null si la clave no está configurada.
 */
export function createSupabaseAdminClient() {
  const secretKey = process.env.SUPABASE_SECRET_KEY ?? "";
  if (secretKey.length < 20) return null;
  return createClient<Database>(serverEnv().NEXT_PUBLIC_SUPABASE_URL, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
