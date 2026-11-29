import { isTestMode } from "../env/test-mode";

/**
 * Demo por rol (ADR 0012). En la página de entrar se puede probar Cortame como cliente,
 * como gestor de peluquería o como administrador, sin correo. Solo si:
 * - el modo prueba de la web está encendido (CORTAME_TEST_MODE, nunca en producción);
 * - existe la clave secreta de Supabase (solo servidor), para entrar sin correo.
 * La base de datos pone su propia condición: sin su modo prueba, no anuncia la demo.
 */
type Env = Partial<
  Record<"CORTAME_TEST_MODE" | "VERCEL_ENV" | "SUPABASE_SECRET_KEY", string | undefined>
>;

export function isDemoEnabled(env: Env): boolean {
  return isTestMode(env) && (env.SUPABASE_SECRET_KEY ?? "").length >= 20;
}

export function isDemoEnabledFromProcess(): boolean {
  return isDemoEnabled({
    CORTAME_TEST_MODE: process.env.CORTAME_TEST_MODE,
    VERCEL_ENV: process.env.VERCEL_ENV,
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY,
  });
}

export const DEMO_ROLES = ["manager", "admin"] as const;
export type DemoRole = (typeof DEMO_ROLES)[number];
