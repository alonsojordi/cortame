import "server-only";
import {
  buildImportPlan,
  IMPORT_FIELDS,
  IMPORT_MAX_BYTES,
  IMPORT_MAX_ROWS,
  parseCsv,
  Temporal,
  type ImportKind,
  type ImportMapping,
  type ImportPlan,
} from "@cortame/core";
import { z } from "zod";
import { requirePanelSession, type PanelSession } from "../auth/guard";
import { getSalonAccess, type SalonAccess } from "../salons/queries";
import type { ImportFailure } from "./types";

/**
 * Lectura y validación de un archivo de importación (RF-63). Cada acción vuelve a leer el
 * archivo y a comprobar todo en el servidor: la vista previa que ve el navegador no vale como
 * prueba. Solo el propietario importa (la base de datos lo vuelve a comprobar). Sin datos
 * personales en errores ni logs (RNF-41).
 */

const column = z.number().int().min(0).max(200).nullable();
const mappingSchema = z
  .object({
    name: column,
    phone: column,
    email: column,
    date: column,
    time: column,
    service: column,
    staff: column,
  })
  .partial();

export const fileSchema = z.object({
  salonId: z.uuid(),
  kind: z.enum(["clients", "appointments"]),
  // Los caracteres nunca pesan menos que 1 byte: el tope real se comprueba en bytes.
  text: z.string().max(IMPORT_MAX_BYTES),
});

export const planSchema = fileSchema.extend({
  mapping: mappingSchema,
  defaultServiceId: z.uuid().nullable(),
  defaultStaffId: z.uuid().nullable(),
});

export interface ReadFile {
  session: PanelSession;
  salon: SalonAccess;
  kind: ImportKind;
  header: string[];
  rows: string[][];
}

/** Lee el CSV y comprueba que quien lo envía es el propietario del salón. */
export async function readImportFile(input: unknown): Promise<ReadFile | ImportFailure> {
  const parsed = fileSchema.safeParse(input);
  if (!parsed.success) return { ok: false, problem: "invalid" };
  const { salonId, kind, text } = parsed.data;
  if (Buffer.byteLength(text, "utf8") > IMPORT_MAX_BYTES) return { ok: false, problem: "too_big" };

  const session = await requirePanelSession();
  const salon = await getSalonAccess(session, salonId);
  if (!salon) return { ok: false, problem: "forbidden" };
  if (salon.role !== "owner") return { ok: false, problem: "forbidden" };

  const csv = parseCsv(text);
  if (!csv.ok) return { ok: false, problem: "unterminated_quote" };
  const [header, ...rows] = csv.rows;
  if (!header || rows.length === 0) return { ok: false, problem: "empty" };
  if (rows.length > IMPORT_MAX_ROWS) return { ok: false, problem: "too_many_rows" };
  return { session, salon, kind, header, rows };
}

export function isFailure<T extends object>(value: T | ImportFailure): value is ImportFailure {
  return "problem" in value;
}

/** Móviles de los clientes que ya tiene el salón (la RLS limita a los de su salón). */
async function existingPhones(session: PanelSession, salonId: string): Promise<Set<string> | null> {
  const phones = new Set<string>();
  const page = 1000;
  // Un salón de 1 a 5 personas no se acerca a 20 000 clientes.
  for (let from = 0; from < 20_000; from += page) {
    const { data, error } = await session.supabase
      .from("clients")
      .select("phone")
      .eq("salon_id", salonId)
      .order("id")
      .range(from, from + page - 1);
    if (error || !data) return null;
    for (const row of data) if (row.phone) phones.add(row.phone);
    if (data.length < page) return phones;
  }
  return null;
}

export type Planned = { file: ReadFile; plan: Extract<ImportPlan, { ok: true }> };

/** El plan de lo que se importaría con este mapeo: igual para la vista previa y para importar. */
export async function planImport(input: unknown): Promise<Planned | ImportFailure> {
  const parsed = planSchema.safeParse(input);
  if (!parsed.success) return { ok: false, problem: "invalid" };
  const file = await readImportFile(parsed.data);
  if (isFailure(file)) return file;
  const mapping: ImportMapping = {};
  for (const field of IMPORT_FIELDS[file.kind]) {
    const index = parsed.data.mapping[field] ?? null;
    if (index !== null && index >= file.header.length) return { ok: false, problem: "invalid" };
    mapping[field] = index;
  }

  const { session, salon } = file;
  const [services, staff, phones] = await Promise.all([
    session.supabase
      .from("services")
      .select("id, name")
      .eq("salon_id", salon.id)
      .eq("active", true),
    session.supabase.from("staff").select("id, name").eq("salon_id", salon.id).eq("active", true),
    existingPhones(session, salon.id),
  ]);
  if (services.error || staff.error || !phones) return { ok: false, problem: "error" };

  const plan = buildImportPlan(file.kind, file.rows, mapping, {
    timeZone: salon.timeZone,
    now: Temporal.Now.instant(),
    services: services.data,
    staff: staff.data,
    existingPhones: phones,
    defaultServiceId: parsed.data.defaultServiceId,
    defaultStaffId: parsed.data.defaultStaffId,
  });
  if (!plan.ok) return { ok: false, problem: "missing_mapping", fields: plan.fields };
  return { file, plan };
}
