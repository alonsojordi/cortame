import type { Browser, Page } from "@playwright/test";
import { inflateRawSync } from "node:zlib";

/**
 * Ayudas para los tests de la reserva pública: datos del salón con la API del Supabase
 * LOCAL y un navegador de cliente sin sesión.
 */

const API = process.env["E2E_SUPABASE_URL"] ?? "http://127.0.0.1:54321";

/** Llama a una función de Postgres por PostgREST con la clave secreta del Supabase local. */
export async function rpc<T>(name: string, body: Record<string, unknown>): Promise<T> {
  return rest<T>(`rpc/${name}`, { method: "POST", body });
}

export async function rest<T>(
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<T> {
  const secret = process.env["E2E_SUPABASE_SECRET_KEY"];
  if (!secret) throw new Error("Falta E2E_SUPABASE_SECRET_KEY (clave secreta del Supabase local)");
  const response = await fetch(`${API}/rest/v1/${path}`, {
    method: init.method ?? "GET",
    headers: {
      apikey: secret,
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  if (!response.ok) throw new Error(`${path}: ${response.status} ${await response.text()}`);
  return (await response.json()) as T;
}

/**
 * Un corte de 30 min (+5 de limpieza) reservable online y los profesionales indicados.
 * El salón abre de lunes a sábado de 9:30 a 20:00 (horario por defecto).
 */
export async function seedBookableSalon(options: {
  salonId?: string;
  name: string;
  staff: string[];
  /** Duración del servicio «Corte» (30 minutos si no se indica). */
  durationMinutes?: number;
}): Promise<{ salonId: string; slug: string; serviceId: string; staffIds: string[] }> {
  let salonId = options.salonId;
  if (!salonId) {
    const slug = options.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60);
    const [salon] = await rest<{ id: string }[]>("salons", {
      method: "POST",
      body: { name: options.name, slug, phone: "+34931112233", address: "Carrer Major 1" },
    });
    salonId = salon?.id ?? "";
  }
  const [{ slug } = { slug: "" }] = await rest<{ slug: string }[]>(
    `salons?id=eq.${salonId}&select=slug`,
  );
  const [service] = await rest<{ id: string }[]>("services", {
    method: "POST",
    body: { salon_id: salonId, name: "Corte", price_cents: 1800, buffer_minutes: 5 },
  });
  await rest("service_phases", {
    method: "POST",
    body: {
      salon_id: salonId,
      service_id: service?.id,
      position: 1,
      kind: "active",
      duration_minutes: options.durationMinutes ?? 30,
    },
  });
  const staff = await rest<{ id: string }[]>("staff", {
    method: "POST",
    body: options.staff.map((name, i) => ({ salon_id: salonId, name, sort_order: i })),
  });
  await rest("staff_services", {
    method: "POST",
    body: staff.map((s) => ({ staff_id: s.id, service_id: service?.id, salon_id: salonId })),
  });
  return { salonId, slug, serviceId: service?.id ?? "", staffIds: staff.map((s) => s.id) };
}

/** Un navegador sin sesión, como el de un cliente, con su propia IP para el límite de tasa. */
export async function clientPage(browser: Browser, page: Page, ip: string) {
  const context = await browser.newContext({
    ...(page.viewportSize() ? { viewport: page.viewportSize() } : {}),
    locale: "es-ES",
    extraHTTPHeaders: { "x-forwarded-for": ip },
  });
  return context.newPage();
}

export function randomIp() {
  return `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
}

export async function fillDetails(page: Page, name: string, phone: string) {
  await page.getByLabel("Nombre").fill(name);
  await page.getByLabel("Móvil").fill(phone);
  await page.getByLabel("Email").fill(emailFor(name));
  await page.getByLabel("He leído la información de privacidad").check();
}

const MAILPIT = process.env["MAILPIT_URL"] ?? "http://127.0.0.1:54324";

export interface AppointmentEmail {
  subject: string;
  text: string;
  attachments: { fileName: string; contentType: string; content: string }[];
}

/**
 * Prefijo del asunto en modo prueba (ADR 0010). La web principal de los e2e lo tiene
 * encendido, como las previews.
 */
export const TEST_SUBJECT_PREFIX = "[Prueba] ";

/**
 * Espera en Mailpit el correo de la cita cuyo asunto empieza por `subject` (RF-34), tras el
 * prefijo de prueba.
 */
export async function waitForAppointmentEmail(
  to: string,
  subject: string,
): Promise<AppointmentEmail> {
  for (let attempt = 0; attempt < 30; attempt++) {
    const response = await fetch(
      `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${to}`)}`,
    );
    const body = (await response.json()) as { messages?: { ID: string; Subject: string }[] };
    const found = body.messages?.find((m) =>
      m.Subject.startsWith(`${TEST_SUBJECT_PREFIX}${subject}`),
    );
    if (found) {
      const message = (await (await fetch(`${MAILPIT}/api/v1/message/${found.ID}`)).json()) as {
        Subject: string;
        Text: string;
        Attachments: { PartID: string; FileName: string; ContentType: string }[];
      };
      const attachments = await Promise.all(
        message.Attachments.map(async (a) => ({
          fileName: a.FileName,
          contentType: a.ContentType,
          content: await (
            await fetch(`${MAILPIT}/api/v1/message/${found.ID}/part/${a.PartID}`)
          ).text(),
        })),
      );
      return { subject: message.Subject, text: message.Text, attachments };
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`No ha llegado el correo "${subject}"`);
}

/** La dirección que fillDetails pone a un nombre. */
export function emailFor(name: string): string {
  return `${name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, ".")}@example.com`;
}

/** Lee el directorio central de un ZIP y devuelve el contenido de cada archivo. */
export function readZip(zip: Buffer): Map<string, Buffer> {
  const end = zip.length - 22;
  if (zip.readUInt32LE(end) !== 0x06054b50) throw new Error("No es un ZIP");
  const count = zip.readUInt16LE(end + 10);
  let pos = zip.readUInt32LE(end + 16);
  const files = new Map<string, Buffer>();
  for (let i = 0; i < count; i += 1) {
    const method = zip.readUInt16LE(pos + 10);
    const size = zip.readUInt32LE(pos + 20);
    const nameLength = zip.readUInt16LE(pos + 28);
    const extraLength = zip.readUInt16LE(pos + 30);
    const commentLength = zip.readUInt16LE(pos + 32);
    const local = zip.readUInt32LE(pos + 42);
    const name = zip.subarray(pos + 46, pos + 46 + nameLength).toString("utf8");
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const body = zip.subarray(start, start + size);
    files.set(name, method === 8 ? inflateRawSync(body) : Buffer.from(body));
    pos += 46 + nameLength + extraLength + commentLength;
  }
  return files;
}

/** Ruta de la ficha de la cita de un salón que lleva ese nombre de contacto (la más próxima). */
export async function appointmentPath(salonId: string, contactName: string): Promise<string> {
  const rows = await rest<{ id: string }[]>(
    `appointments?salon_id=eq.${salonId}&contact_name=eq.${encodeURIComponent(contactName)}&select=id&order=starts_at&limit=1`,
  );
  if (!rows[0]) throw new Error(`No hay cita de ${contactName}`);
  return `/panel/salones/${salonId}/agenda/cita/${rows[0].id}`;
}
