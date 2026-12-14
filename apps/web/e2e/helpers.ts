import AxeBuilder from "@axe-core/playwright";
import { createHmac } from "node:crypto";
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
  // Next.js envía los metadatos en streaming en las páginas dinámicas: el <title> puede
  // llegar justo después del contenido. Se exige que exista antes de analizar (WCAG 2.4.2).
  await expect(page).toHaveTitle(/\S/);
  // Tras una acción del servidor la página se refresca y el <title> puede desaparecer un
  // instante. Se repite el análisis hasta que la página se asienta; si la infracción es real,
  // sigue fallando al agotar el tiempo.
  await expect
    .poll(
      async () => {
        const results = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
          .analyze();
        return results.violations.map(
          (v) => `${v.id}: ${v.help} [${v.nodes.map((n) => n.target.join(" ")).join(" | ")}]`,
        );
      },
      { timeout: 5000 },
    )
    .toEqual([]);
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

function base32Decode(input: string): Buffer {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const char of input.replace(/=+$/, "").toUpperCase()) {
    const index = alphabet.indexOf(char);
    if (index < 0) throw new Error("Clave TOTP no válida");
    bits += index.toString(2).padStart(5, "0");
  }
  const bytes = bits.match(/.{8}/g) ?? [];
  return Buffer.from(bytes.map((byte) => parseInt(byte, 2)));
}

/** Código TOTP (RFC 6238: SHA-1, 6 cifras, 30 s), como lo calcula una app de autenticación. */
export function totp(secret: string, now: number = Date.now()): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(now / 1000 / 30)));
  const hmac = createHmac("sha1", base32Decode(secret)).update(counter).digest();
  const offset = (hmac[hmac.length - 1] ?? 0) & 0x0f;
  const code = (hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return code.toString().padStart(6, "0");
}

/** Activa la MFA desde /panel/seguridad/activar y devuelve la clave TOTP. */
export async function enrollTotp(page: Page): Promise<string> {
  await expect(page).toHaveURL(/\/panel\/seguridad\/activar/);
  await page.getByRole("button", { name: "Empezar" }).click();
  const secret = (await page.getByTestId("totp-secret").textContent())?.trim() ?? "";
  expect(secret).toMatch(/^[A-Z2-7]+=*$/);
  await page.getByLabel("Código de 6 cifras").fill(totp(secret));
  await page.getByRole("button", { name: "Activar" }).click();
  await expect(page).toHaveURL(/\/panel$/);
  return secret;
}

/**
 * Enlace de acceso generado con la API de administración del Supabase LOCAL, sin enviar
 * correo. Sirve para volver a entrar con la misma cuenta sin esperar al límite de un correo
 * por minuto (auth.email.max_frequency). El flujo con correo real lo cubre acceso.spec.ts.
 */
export async function adminMagicLink(email: string): Promise<string> {
  const secret = process.env["E2E_SUPABASE_SECRET_KEY"];
  if (!secret) throw new Error("Falta E2E_SUPABASE_SECRET_KEY (clave secreta del Supabase local)");
  const api = process.env["E2E_SUPABASE_URL"] ?? "http://127.0.0.1:54321";
  const response = await fetch(`${api}/auth/v1/admin/generate_link`, {
    method: "POST",
    headers: {
      apikey: secret,
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ type: "magiclink", email }),
  });
  const body = (await response.json()) as { hashed_token?: string };
  if (!response.ok || !body.hashed_token) throw new Error(`generate_link: ${response.status}`);
  return `/auth/confirm?token_hash=${body.hashed_token}&type=email`;
}

/**
 * Crea un salón con una cuenta nueva, activa la MFA (RNF-01) y abre la página del salón.
 * Devuelve el id del salón.
 */
export async function createOwnedSalon(page: Page, email: string, name: string): Promise<string> {
  await signIn(page, email);
  await page.goto("/panel/salon/nuevo");
  await page.getByLabel("Nombre del salón").fill(name);
  await page.getByLabel("He leído y acepto el contrato de encargo del tratamiento").check();
  await page.getByRole("button", { name: "Crear salón" }).click();
  await enrollTotp(page);
  await page.getByRole("link", { name }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  const id = new URL(page.url()).pathname.split("/").at(-1) ?? "";
  expect(id).toMatch(/^[0-9a-f-]{36}$/);
  return id;
}

/**
 * Borra una cuenta del Supabase LOCAL, si existe, para empezar un test desde cero
 * (por ejemplo, sin un factor de MFA de una ejecución anterior).
 */
export async function deleteAuthUser(email: string): Promise<void> {
  const secret = process.env["E2E_SUPABASE_SECRET_KEY"];
  if (!secret) throw new Error("Falta E2E_SUPABASE_SECRET_KEY (clave secreta del Supabase local)");
  const api = process.env["E2E_SUPABASE_URL"] ?? "http://127.0.0.1:54321";
  const headers = {
    apikey: secret,
    Authorization: `Bearer ${secret}`,
    "Content-Type": "application/json",
  };
  // generate_link devuelve el id de la cuenta (y la crea si no existe).
  const response = await fetch(`${api}/auth/v1/admin/generate_link`, {
    method: "POST",
    headers,
    body: JSON.stringify({ type: "magiclink", email }),
  });
  const body = (await response.json()) as { id?: string };
  if (!body.id) throw new Error(`generate_link: ${response.status}`);
  const deleted = await fetch(`${api}/auth/v1/admin/users/${body.id}`, {
    method: "DELETE",
    headers,
  });
  if (!deleted.ok) throw new Error(`delete user: ${deleted.status}`);
}

/**
 * En el móvil, cuenta, idioma y modo oscuro están tras el botón con el icono de persona de la
 * cabecera: lo abre. En escritorio están a la vista y no hace nada.
 */
export async function openAccountMenu(page: Page): Promise<void> {
  const toggle = page.getByRole("banner").locator(".site-tools-toggle");
  const narrow = (page.viewportSize()?.width ?? 1280) < 960;
  if (!narrow && !(await toggle.isVisible())) return;
  // Se reintenta por si el clic llega antes de que la página termine de cargar.
  await expect(async () => {
    if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true", { timeout: 1000 });
  }).toPass({ timeout: 10_000 });
}

/**
 * En el móvil, las secciones del salón son una barra fija abajo con las más usadas y un botón
 * «Más» con el resto: abre «Más». En escritorio el menú ya está a la vista y no hace nada.
 */
export async function openSalonMenu(page: Page): Promise<void> {
  const toggle = page
    .getByRole("navigation", { name: "Secciones del salón" })
    .getByRole("button", { name: "Más" });
  // En pantallas estrechas (menos de 60rem) el botón existe siempre: se espera a que cargue
  // la página del salón. En escritorio el menú ya está a la vista.
  const narrow = (page.viewportSize()?.width ?? 1280) < 960;
  if (!narrow && !(await toggle.isVisible())) return;
  // Se reintenta por si el clic llega antes de que la página termine de cargar.
  await expect(async () => {
    if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true", { timeout: 1000 });
  }).toPass({ timeout: 10_000 });
}

/**
 * Deja el modo oscuro elegido, como si la persona hubiera pulsado el botón de tema.
 * Hay que cargar la página (o recargarla) después. El claro es el de por defecto.
 */
export async function chooseDarkMode(page: Page) {
  await page
    .context()
    .addCookies([{ name: "cortame_tema", value: "dark", domain: "localhost", path: "/" }]);
}

/**
 * Abre una «i» de ayuda y espera a que se vea su texto. Reintenta todo junto: si se pulsa antes
 * de que la página esté lista, el clic no hace nada, y si la página se vuelve a montar después,
 * la «i» se cierra sola.
 */
export async function openInfoTip(page: Page, helpText: string | RegExp, index = 0) {
  const button = page.getByRole("button", { name: "Más información" }).nth(index);
  const help = page.getByText(helpText);
  await expect(async () => {
    if ((await button.getAttribute("aria-expanded")) !== "true") await button.click();
    await expect(help).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 10_000 });
}
