import { authNextSchema } from "@cortame/core";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@cortame/i18n";
import { z } from "zod";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { serverEnv } from "@/server/env";
import { setRememberCookie } from "@/server/auth/remember";
import { REMEMBER_COOKIE, rememberPending } from "@/server/supabase/cookie-options";
import { createSupabaseServerClient } from "@/server/supabase/server";

/**
 * Destino del enlace mágico. Acepta las dos formas que documenta Supabase SSR:
 * - `token_hash` + `type`: el correo de nuestro Send Email Hook (supabase/functions/send-email).
 * - `code` (PKCE): la plantilla por defecto de Supabase, que pasa antes por /auth/v1/verify.
 * `locale` es el idioma que la persona tenía elegido al pedir el enlace: se vuelve a él.
 * `type=recovery` (o `next=contrasena` con PKCE) es el enlace para crear una contraseña
 * nueva (ADR 0015): tras canjearlo se va a /panel/contrasena. `next` solo admite destinos
 * de una lista cerrada, para que no sirva de redirección abierta.
 * El enlace es de un solo uso y caduca a los 10 minutos (supabase/config.jsonc, RNF-02).
 * Las redirecciones usan SITE_URL, nunca la cabecera Host de la petición.
 * «Recordarme en este dispositivo» (ADR 0018) solo cuenta si la casilla se marcó en este
 * mismo navegador al pedir el enlace (cookie cortame_recordar=pedido). En otro navegador,
 * la sesión se cierra al cerrarlo.
 */
const tokenHashSchema = z.object({
  token_hash: z.string().min(10).max(512),
  type: z.enum(["email", "recovery"]),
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

  const remember = rememberPending((await cookies()).get(REMEMBER_COOKIE)?.value);
  const supabase = await createSupabaseServerClient({ remember });
  const { error } = byTokenHash.success
    ? await supabase.auth.verifyOtp(byTokenHash.data)
    : byCode.success
      ? await supabase.auth.exchangeCodeForSession(byCode.data.code)
      : { error: new Error("sin parámetros") };
  if (error) return failure;

  await setRememberCookie(remember ? "recordar" : null);

  const recovery =
    (byTokenHash.success && byTokenHash.data.type === "recovery") ||
    authNextSchema.safeParse(params["next"]).success;
  return NextResponse.redirect(
    new URL(localized(locale, recovery ? "/panel/contrasena" : "/panel"), site),
  );
}
