import { isTestMode } from "../env/test-mode";

/**
 * Cuenta de prueba y salones demo (ADR 0012, ADR 0017). Solo con:
 * - el modo prueba de la web está encendido (CORTAME_TEST_MODE, nunca en producción);
 * - existe la clave secreta de Supabase (solo servidor), para consultar la demo.
 * La base de datos pone su propia condición: sin su modo prueba, no reconoce las cuentas demo.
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

export const DEMO_ROLES = ["manager"] as const;
export type DemoRole = (typeof DEMO_ROLES)[number];
