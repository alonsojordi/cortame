import "server-only";
import { createServerClient } from "@supabase/ssr";
import type { Database } from "@cortame/db";
import { cookies } from "next/headers";
import { serverEnv } from "../env";

/**
 * Cliente de Supabase para Server Components, Server Actions y Route Handlers.
 * Sigue la guía oficial "Server-Side Auth for Next.js": la sesión vive en cookies
 * HttpOnly gestionadas por @supabase/ssr (RNF-03). Crear uno nuevo por petición.
 */
export async function createSupabaseServerClient() {
  // cookies() primero: marca la página como dinámica antes de leer el entorno.
  const cookieStore = await cookies();
  const env = serverEnv();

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
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Desde un Server Component no se pueden escribir cookies; proxy.ts ya refresca la sesión.
          }
        },
      },
    },
  );
}
