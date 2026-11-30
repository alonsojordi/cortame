import "server-only";
import { isPlatformAdminFromProcess } from "../admin/config";
import { createSupabaseServerClient } from "../supabase/server";

/**
 * Lo mínimo para pintar el menú de la cuenta en la cabecera: si hay sesión y si es administración de la
 * plataforma. No protege nada: cada página sigue llamando a su guard (requirePanelSession o
 * requirePlatformAdmin). getClaims verifica la firma del JWT.
 */
export async function getAccountMenu(): Promise<{ isAdmin: boolean } | null> {
  // Sin Supabase configurado (una preview sin variables) las páginas públicas siguen
  // funcionando, como en proxy.ts.
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
    return null;
  }
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return null;
  return { isAdmin: isPlatformAdminFromProcess(data.claims.email) };
}
