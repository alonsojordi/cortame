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
import {
  isManagePagePath,
  NEW_APPOINTMENT_COOKIE,
  NEW_APPOINTMENT_HEADER,
  parseNewAppointmentFlag,
} from "./server/manage/new-appointment-flag";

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

  // Aviso de «cita recién reservada» (ADR 0044): cookie de un solo uso. La cabecera interna nunca
  // se acepta de fuera; solo la pone este proxy, en la primera lectura (GET, no precarga) de la
  // página de esa cita, y ahí mismo se borra la cookie.
  requestHeaders.delete(NEW_APPOINTMENT_HEADER);
  const newAppointment = parseNewAppointmentFlag(
    request.cookies.get(NEW_APPOINTMENT_COOKIE)?.value,
  );
  const consumeNewAppointment =
    newAppointment !== null &&
    request.method === "GET" &&
    !request.headers.has("next-router-prefetch") &&
    request.headers.get("purpose") !== "prefetch" &&
    isManagePagePath(request.nextUrl.pathname);
  if (consumeNewAppointment) requestHeaders.set(NEW_APPOINTMENT_HEADER, newAppointment);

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
  if (consumeNewAppointment) {
    response.cookies.set(NEW_APPOINTMENT_COOKIE, "", {
      httpOnly: true,
      sameSite: "lax",
      // Mismo criterio que al crearla: si no, el navegador no la sobrescribe.
      secure: process.env.NODE_ENV === "production" || request.nextUrl.protocol === "https:",
      // Misma ruta con la que se creó (sin barra final).
      path: request.nextUrl.pathname.replace(/\/$/, ""),
      maxAge: 0,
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
