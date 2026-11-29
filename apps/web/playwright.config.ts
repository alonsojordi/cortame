import { defineConfig, devices } from "@playwright/test";

/**
 * Tests de extremo a extremo (RNF-82) y de accesibilidad (RNF-61).
 * Requieren Supabase local (`pnpm db:start`) y la web compilada (`pnpm build`).
 * PW_CHROMIUM_PATH permite usar un Chromium ya instalado en lugar del de Playwright.
 */
const executablePath = process.env.PW_CHROMIUM_PATH;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: "http://localhost:3000",
    trace: "off",
    // Idioma del navegador: next-intl redirige según Accept-Language.
    locale: "es-ES",
    ...(executablePath ? { launchOptions: { executablePath } } : {}),
  },
  projects: [
    { name: "movil", use: { ...devices["Pixel 7"] } },
    { name: "escritorio", use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: {
    command: "pnpm start",
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
