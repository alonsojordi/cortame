import "server-only";
import { cookies } from "next/headers";
import { serverEnv } from "../env";
import {
  REMEMBER_COOKIE,
  REMEMBER_PENDING,
  REMEMBER_PENDING_MAX_AGE,
  rememberCookieOptions,
} from "../supabase/cookie-options";

/**
 * Guarda o borra la cookie de «Recordarme en este dispositivo» (ADR 0018).
 * - "pedido": casilla marcada al pedir el enlace mágico, 15 minutos.
 * - "recordar": sesión iniciada con la casilla marcada, 400 días.
 * - null: sin casilla, al salir o en cualquier otra entrada. Se borra con el mismo path.
 */
export async function setRememberCookie(state: "pedido" | "recordar" | null): Promise<void> {
  const cookieStore = await cookies();
  if (state === null) {
    cookieStore.delete({ name: REMEMBER_COOKIE, path: "/" });
    return;
  }
  const secure = serverEnv().SITE_URL.startsWith("https:");
  cookieStore.set(
    REMEMBER_COOKIE,
    state === "pedido" ? REMEMBER_PENDING : "1",
    rememberCookieOptions(secure, state === "pedido" ? REMEMBER_PENDING_MAX_AGE : undefined),
  );
}
