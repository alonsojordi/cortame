import { z } from "zod";

/**
 * Acceso de prueba sin correo, para revisar las previews (ADR 0005).
 * Solo se activa si se cumplen TODAS estas condiciones:
 * - TEST_LOGIN_ENABLED vale exactamente "true";
 * - no es el entorno de producción de Vercel (VERCEL_ENV !== "production");
 * - existe la clave secreta de Supabase (solo servidor) para crear el acceso.
 * Si falta cualquiera, devuelve null: el botón no aparece y la acción no hace nada.
 */
export const DEFAULT_TEST_LOGIN_EMAIL = "pruebas@example.com";

export interface TestLoginConfig {
  email: string;
  secretKey: string;
}

type Env = Partial<
  Record<
    "TEST_LOGIN_ENABLED" | "VERCEL_ENV" | "SUPABASE_SECRET_KEY" | "TEST_LOGIN_EMAIL",
    string | undefined
  >
>;

/** Lee la configuración del entorno del proceso (solo en servidor). */
export function testLoginConfigFromProcess(): TestLoginConfig | null {
  return testLoginConfig({
    TEST_LOGIN_ENABLED: process.env.TEST_LOGIN_ENABLED,
    VERCEL_ENV: process.env.VERCEL_ENV,
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY,
    TEST_LOGIN_EMAIL: process.env.TEST_LOGIN_EMAIL,
  });
}

export function testLoginConfig(env: Env): TestLoginConfig | null {
  if (env.TEST_LOGIN_ENABLED !== "true") return null;
  if (env.VERCEL_ENV === "production") return null;
  const secretKey = env.SUPABASE_SECRET_KEY ?? "";
  if (secretKey.length < 20) return null;
  const email = z.email().safeParse(env.TEST_LOGIN_EMAIL ?? DEFAULT_TEST_LOGIN_EMAIL);
  if (!email.success) return null;
  return { email: email.data, secretKey };
}
