import { createServerClient } from "@supabase/ssr";
import createIntlMiddleware from "next-intl/middleware";
import { NextRequest, NextResponse } from "next/server";
import { routing } from "./i18n/routing";
import { contentSecurityPolicy, createNonce } from "./server/security/headers";
import {
  REMEMBER_COOKIE,
  authCookieOptions,
  wantsRemember,
} from "./server/supabase/cookie-options";

import { LAST_SALON_COOKIE, lastSalonFromPath } from "./server/salons/last-salon";

const handleI18nRouting = createIntlMiddleware(routing);

interface PendingCookie {
  name: string;
  value: string;
  options: Parameters<NextResponse["cookies"]["set"]>[2];
}

/**
 * Se ejecuta en cada petición de página (Next.js 16: proxy.ts sustituye a middleware.ts).
 * 1. Refresca la sesión de Supabase (guía oficial de Supabase SSR para Next.js).
 * 2. Genera el nonce y la CSP (guía oficial de CSP de Next.js).
 * 3. Resuelve el idioma con next-intl, salvo en /auth, que no lleva idioma en la URL.
 */
export async function proxy(request: NextRequest) {
  const pendingCookies: PendingCookie[] = [];
  let noCacheHeaders: Record<string, string> = {};

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  // Sin Supabase configurado (p. ej. una preview sin variables) las páginas públicas
  // siguen funcionando; solo el login y el panel lo necesitan.
  if (supabaseUrl && supabaseKey) {
    await refreshSession(request, supabaseUrl, supabaseKey, pendingCookies, (headers) => {
      noCacheHeaders = headers;
    });
  }

  const remember = wantsRemember(request.cookies.get(REMEMBER_COOKIE)?.value);
  const nonce = createNonce();
  const csp = contentSecurityPolicy(nonce, process.env.NODE_ENV === "development");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = request.nextUrl.pathname.startsWith("/auth/")
    ? NextResponse.next({ request: { headers: requestHeaders } })
    : handleI18nRouting(new NextRequest(request, { headers: requestHeaders }));

  response.headers.set("Content-Security-Policy", csp);
  // «Mis salones» pone primero el último salón que se abrió (ADR 0036).
  // Solo al abrir la página (GET) y solo si cambia: nunca en las acciones de formulario.
  const lastSalon = request.method === "GET" ? lastSalonFromPath(request.nextUrl.pathname) : null;
  if (lastSalon && request.cookies.get(LAST_SALON_COOKIE)?.value !== lastSalon) {
    response.cookies.set(LAST_SALON_COOKIE, lastSalon, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 180,
    });
  }
  for (const { name, value, options } of pendingCookies) {
    // Solo de sesión, salvo que la persona marcara «Recordarme» (ADR 0018, RNF-54).
    response.cookies.set(name, value, authCookieOptions(options, remember));
  }
  for (const [key, value] of Object.entries(noCacheHeaders)) {
    response.headers.set(key, value);
  }
  return response;
}

/**
 * Las peticiones de precarga (prefetch) también pasan por el proxy. next-intl necesita
 * reescribir «/» a «/es» en ellas; si se saltan el proxy, devuelven 404 (la portada precarga
 * «?ciudad=…&_rsc=…»). La guía de CSP de Next.js las excluye solo para ahorrar el nonce,
 * pero aquí el idioma de la ruta es más importante.
 */
export const config = {
  matcher: ["/((?!api|_next/static|_next/image|fonts|favicon.ico|.*\\..*).*)"],
};

/** Refresca la sesión de Supabase (guía oficial de Supabase SSR para Next.js). */
async function refreshSession(
  request: NextRequest,
  url: string,
  key: string,
  pendingCookies: PendingCookie[],
  onHeaders: (headers: Record<string, string>) => void,
) {
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const cookie of cookiesToSet) {
          // Actualiza la petición para que los Server Components vean la sesión refrescada.
          request.cookies.set(cookie.name, cookie.value);
          pendingCookies.push(cookie);
        }
        onHeaders(headers);
      },
    },
  });
  // getClaims valida el JWT; no usar getSession en servidor (aviso de la documentación de Supabase).
  await supabase.auth.getClaims();
}
