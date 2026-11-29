import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/** Recoge los errores de consola, incluidas las violaciones de CSP. */
export function collectConsoleErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  return errors;
}

/** Comprueba que los estilos de @cortame/tokens están aplicados. */
export async function expectTokensApplied(page: Page) {
  const fondo = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue("--color-fondo").trim(),
  );
  expect(fondo).not.toBe("");
}

/** Analiza la página con axe contra WCAG 2.2 AA (RNF-60, RNF-61). */
export async function expectNoA11yViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
}

const MAILPIT = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";

/** Devuelve el enlace de acceso del último email recibido por esa dirección en Mailpit. */
export interface ReceivedEmail {
  subject: string;
  html: string;
  link: string;
}

export async function getMagicLink(email: string): Promise<string> {
  return (await getMagicLinkEmail(email)).link;
}

export async function getMagicLinkEmail(email: string): Promise<ReceivedEmail> {
  for (let attempt = 0; attempt < 20; attempt++) {
    const response = await fetch(
      `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`,
    );
    const body = (await response.json()) as { messages?: { ID: string }[] };
    const id = body.messages?.[0]?.ID;
    if (id) {
      const message = (await (await fetch(`${MAILPIT}/api/v1/message/${id}`)).json()) as {
        HTML: string;
        Subject: string;
      };
      const match = message.HTML.match(/href="([^"]*\/auth\/confirm[^"]*)"/);
      if (match?.[1]) {
        return {
          subject: message.Subject,
          html: message.HTML,
          link: match[1].replaceAll("&amp;", "&"),
        };
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("No ha llegado el email con el enlace");
}

/** Entra con enlace mágico desde /entrar (castellano) y espera al panel. */
export async function signIn(page: Page, email: string): Promise<void> {
  await page.goto("/entrar");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Enviarme el enlace" }).click();
  await expect(page.getByRole("status")).toBeVisible();
  await page.goto(await getMagicLink(email));
  await expect(page).toHaveURL(/\/panel$/);
}
