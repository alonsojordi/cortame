import { DEFAULT_LOCALE, isLocale, type Locale } from "@cortame/i18n";
import { z } from "zod";
import { NextResponse, type NextRequest } from "next/server";
import { serverEnv } from "@/server/env";
import { createSupabaseServerClient } from "@/server/supabase/server";

/**
 * Destino del enlace mágico. Acepta las dos formas que documenta Supabase SSR:
 * - `token_hash` + `type`: el correo de nuestro Send Email Hook (supabase/functions/send-email).
 * - `code` (PKCE): la plantilla por defecto de Supabase, que pasa antes por /auth/v1/verify.
 * `locale` es el idioma que la persona tenía elegido al pedir el enlace: se vuelve a él.
 * El enlace es de un solo uso y caduca a los 10 minutos (supabase/config.jsonc, RNF-02).
 * Las redirecciones usan SITE_URL, nunca la cabecera Host de la petición.
 */
const tokenHashSchema = z.object({
  token_hash: z.string().min(10).max(512),
  type: z.literal("email"),
});
const codeSchema = z.object({ code: z.string().min(10).max(512) });

function localized(locale: Locale, path: string): string {
  return locale === DEFAULT_LOCALE ? path : `/${locale}${path}`;
}

export async function GET(request: NextRequest) {
  const site = serverEnv().SITE_URL;
  const params = Object.fromEntries(request.nextUrl.searchParams);
  const requested = params["locale"];
  const locale: Locale = requested && isLocale(requested) ? requested : DEFAULT_LOCALE;
  const failure = NextResponse.redirect(new URL(localized(locale, "/entrar?error=enlace"), site));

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

  return NextResponse.redirect(new URL(localized(locale, "/panel"), site));
}
