import "server-only";
import { z } from "zod";

/**
 * Variables de entorno validadas en servidor. Las NEXT_PUBLIC_* son públicas por diseño
 * (URL del proyecto y clave publicable); la protección real está en las políticas RLS.
 */
const envSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(20),
  SITE_URL: z.url(),
});

export type ServerEnv = z.infer<typeof envSchema>;

let cached: ServerEnv | undefined;

export function serverEnv(): ServerEnv {
  cached ??= envSchema.parse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    SITE_URL: process.env.SITE_URL ?? vercelPreviewUrl(),
  });
  return cached;
}

/**
 * En las previews de Vercel, si no se define SITE_URL, se usa la URL estable de la rama
 * (variable de sistema VERCEL_BRANCH_URL). Nunca se usa la cabecera Host de la petición.
 */
function vercelPreviewUrl(): string | undefined {
  const branchUrl = process.env.VERCEL_BRANCH_URL;
  return process.env.VERCEL_ENV === "preview" && branchUrl ? `https://${branchUrl}` : undefined;
}
