/**
 * Modo prueba de la web (ADR 0010, RNF-35). Mientras Cortame solo lo usan amigos, avisa de
 * que es una versión de prueba y deja aplazar la MFA de propietarios aunque el salón ya
 * tenga citas.
 * - Solo se enciende si CORTAME_TEST_MODE vale exactamente "true".
 * - Nunca en el entorno de producción de Vercel (VERCEL_ENV === "production").
 * Cualquier otro valor, o la variable sin definir, lo deja apagado (fallo seguro).
 * La base de datos tiene su propio interruptor (app.environment) y aplica la misma regla.
 */
type Env = Partial<Record<"CORTAME_TEST_MODE" | "VERCEL_ENV", string | undefined>>;

export function isTestMode(env: Env): boolean {
  return env.CORTAME_TEST_MODE === "true" && env.VERCEL_ENV !== "production";
}

/** Lee el modo del entorno del proceso (solo en servidor). */
export function isTestModeFromProcess(): boolean {
  return isTestMode({
    CORTAME_TEST_MODE: process.env.CORTAME_TEST_MODE,
    VERCEL_ENV: process.env.VERCEL_ENV,
  });
}
