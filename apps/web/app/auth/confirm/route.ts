import { z } from "zod";
import { NextResponse, type NextRequest } from "next/server";
import { serverEnv } from "@/server/env";
import { createSupabaseServerClient } from "@/server/supabase/server";

/**
 * Destino del enlace mágico (flujo token_hash de la guía oficial de Supabase SSR).
 * El token es de un solo uso y caduca a los 10 minutos (supabase/config.jsonc, RNF-02).
 * Las redirecciones usan SITE_URL, nunca la cabecera Host de la petición.
 */
const querySchema = z.object({
  token_hash: z.string().min(10).max(512),
  type: z.literal("email"),
});

export async function GET(request: NextRequest) {
  const site = serverEnv().SITE_URL;
  const parsed = querySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) {
    return NextResponse.redirect(new URL("/entrar?error=enlace", site));
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.verifyOtp(parsed.data);
  if (error) {
    return NextResponse.redirect(new URL("/entrar?error=enlace", site));
  }
  return NextResponse.redirect(new URL("/panel", site));
}
