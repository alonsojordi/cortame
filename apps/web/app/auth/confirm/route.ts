import { z } from "zod";
import { NextResponse, type NextRequest } from "next/server";
import { serverEnv } from "@/server/env";
import { createSupabaseServerClient } from "@/server/supabase/server";

/**
 * Destino del enlace mágico. Acepta las dos formas que documenta Supabase SSR:
 * - `token_hash` + `type`: nuestras plantillas propias (local y entornos con SMTP propio).
 * - `code` (PKCE): la plantilla por defecto de Supabase, que pasa antes por /auth/v1/verify.
 * El enlace es de un solo uso y caduca a los 10 minutos (supabase/config.jsonc, RNF-02).
 * Las redirecciones usan SITE_URL, nunca la cabecera Host de la petición.
 */
const tokenHashSchema = z.object({
  token_hash: z.string().min(10).max(512),
  type: z.literal("email"),
});
const codeSchema = z.object({ code: z.string().min(10).max(512) });

export async function GET(request: NextRequest) {
  const site = serverEnv().SITE_URL;
  const params = Object.fromEntries(request.nextUrl.searchParams);
  const failure = NextResponse.redirect(new URL("/entrar?error=enlace", site));

  const byTokenHash = tokenHashSchema.safeParse(params);
  const byCode = codeSchema.safeParse(params);
  if (!byTokenHash.success && !byCode.success) return failure;

  const supabase = await createSupabaseServerClient();
  const { error } = byTokenHash.success
    ? await supabase.auth.verifyOtp(byTokenHash.data)
    : byCode.success
      ? await supabase.auth.exchangeCodeForSession(byCode.data.code)
      : { error: new Error("sin parámetros") };
  if (error) return failure;

  return NextResponse.redirect(new URL("/panel", site));
}
