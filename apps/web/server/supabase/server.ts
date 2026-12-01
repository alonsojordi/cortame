import "server-only";
import { createServerClient } from "@supabase/ssr";
import type { Database } from "@cortame/db";
import { cookies } from "next/headers";
import { serverEnv } from "../env";
import { REMEMBER_COOKIE, authCookieOptions, wantsRemember } from "./cookie-options";

/**
 * Cliente de Supabase para Server Components, Server Actions y Route Handlers.
 * Sigue la guía oficial "Server-Side Auth for Next.js": la sesión vive en cookies
 * gestionadas por @supabase/ssr (RNF-03), solo de sesión salvo «Recordarme» (ADR 0018). Crear uno nuevo por petición.
 */
export async function createSupabaseServerClient(options: { remember?: boolean } = {}) {
  // cookies() primero: marca la página como dinámica antes de leer el entorno.
  const cookieStore = await cookies();
  const env = serverEnv();
  // Al entrar, la acción dice si hay que recordar a la persona; después, lo dice su cookie.
  const remember = options.remember ?? wantsRemember(cookieStore.get(REMEMBER_COOKIE)?.value);

  return createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            for (const { name, value, options: cookieOptions } of cookiesToSet) {
              cookieStore.set(name, value, authCookieOptions(cookieOptions, remember));
            }
          } catch {
            // Desde un Server Component no se pueden escribir cookies; proxy.ts ya refresca la sesión.
          }
        },
      },
    },
  );
}
