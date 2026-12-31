import { defineConfig, devices } from "@playwright/test";

/**
 * Tests de extremo a extremo (RNF-82) y de accesibilidad (RNF-61).
 * Requieren Supabase local (`pnpm db:start`) y la web compilada (`pnpm build`).
 * PW_CHROMIUM_PATH permite usar un Chromium ya instalado en lugar del de Playwright.
 */
const executablePath = process.env.PW_CHROMIUM_PATH;
const SIN_MODO_PRUEBA = /sin-modo-prueba\//;
// Firefox y WebKit (Safari) solo con E2E_NAVEGADORES=todos, y solo para el flujo de reserva y
// gestión de la cita (RNF-82): los corre navegadores.yml cada semana, no cada PR (ADR 0057).
const OTROS_NAVEGADORES = process.env.E2E_NAVEGADORES === "todos";
const FLUJO_DE_RESERVA = /(reserva|gestion|confirmar-asistencia|ver-mas-dias)\.spec\.ts$/;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: "http://localhost:3000",
    trace: "off",
    // Idioma del navegador. No cambia el idioma de la web (ADR 0011), pero sí el formato de fechas.
    locale: "es-ES",
    ...(executablePath ? { launchOptions: { executablePath } } : {}),
  },
  // Dos webs con la misma build y la misma base de datos local (ADR 0010):
  // - la principal (3000), con el modo prueba de .env.local, como las previews;
  // - otra (3001) sin modo prueba, como será producción, solo para e2e/sin-modo-prueba/.
  projects: [
    { name: "movil", use: { ...devices["Pixel 7"] }, testIgnore: SIN_MODO_PRUEBA },
    { name: "escritorio", use: { ...devices["Desktop Chrome"] }, testIgnore: SIN_MODO_PRUEBA },
    ...(OTROS_NAVEGADORES
      ? [
          {
            name: "firefox",
            testMatch: FLUJO_DE_RESERVA,
            use: { ...devices["Desktop Firefox"], launchOptions: {} },
          },
          {
            name: "webkit",
            testMatch: FLUJO_DE_RESERVA,
            use: { ...devices["iPhone 15"], launchOptions: {} },
          },
        ]
      : []),
    {
      name: "movil-sin-modo-prueba",
      testMatch: SIN_MODO_PRUEBA,
      use: { ...devices["Pixel 7"], baseURL: "http://localhost:3001" },
    },
    {
      name: "escritorio-sin-modo-prueba",
      testMatch: SIN_MODO_PRUEBA,
      use: { ...devices["Desktop Chrome"], baseURL: "http://localhost:3001" },
    },
  ],
  webServer: [
    {
      command: "pnpm start",
      url: "http://localhost:3000",
      // Claves VAPID de pega, solo para los e2e de los avisos (RF-44): tienen el formato
      // correcto pero no pertenecen a ningún servicio. Nunca se usan fuera de los tests.
      env: {
        VAPID_PUBLIC_KEY:
          "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM",
        VAPID_PRIVATE_KEY: "UUxI4O8-FbRouAevSmBQ6o18hgE4nSG3qwvJTfKc-ls",
        VAPID_SUBJECT: "mailto:pruebas@example.com",
        // Clave de pega de la tarea diaria de bajas (RF-65), solo para los e2e.
        CRON_SECRET: "clave-de-pega-solo-para-e2e-0123456789",
      },
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      // Las variables del proceso ganan a las de .env.local en Next.js.
      command: "pnpm exec next start --port 3001",
      url: "http://localhost:3001",
      env: { CORTAME_TEST_MODE: "false" },
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
  ],
});
