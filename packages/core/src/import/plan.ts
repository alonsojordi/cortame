import { foldSearch } from "../schemas/client";
import { normalizePhone } from "../schemas/salon";
import { localToInstant, Temporal } from "../time";

/**
 * Importación de clientes y citas futuras desde un CSV (RF-63). Todo son funciones puras: de
 * las filas ya leídas y del mapeo de columnas al plan de lo que se va a crear y a la lista de
 * errores por fila. El servidor lo vuelve a calcular al importar; nunca se fía de la vista
 * previa del navegador.
 */

/** Límites: la función de Postgres corre en una sola transacción y la API corta a los 8 s. */
export const IMPORT_MAX_ROWS = 2000;
export const IMPORT_MAX_BYTES = 1_000_000;
export const IMPORT_NAME_MAX = 80;

export type ImportKind = "clients" | "appointments";

export const IMPORT_FIELDS = {
  clients: ["name", "phone", "email"],
  appointments: ["name", "phone", "email", "date", "time", "service", "staff"],
} as const satisfies Record<ImportKind, readonly string[]>;

export type ImportField = (typeof IMPORT_FIELDS)["appointments"][number];

/** Índice de la columna del CSV que lleva cada campo; null o ausente: sin columna. */
export type ImportMapping = Partial<Record<ImportField, number | null>>;

/** Campos sin los que no se puede importar. */
export function requiredImportFields(kind: ImportKind): readonly ImportField[] {
  return kind === "clients" ? ["name", "phone"] : ["name", "phone", "date"];
}

// Nombres de columna que se reconocen solos, sin tildes, minúsculas y sin separadores. Incluye
// las columnas del propio archivo que exporta Cortame y las más comunes de otras agendas.
const SYNONYMS: Record<ImportField, readonly string[]> = {
  name: ["nombre", "name", "cliente", "clienta", "nombrecompleto", "nom", "client", "contacto"],
  phone: ["movil", "telefono", "tel", "phone", "mobile", "celular", "telefonomovil", "mobil"],
  email: ["email", "correo", "correoelectronico", "mail", "emailcontacto", "ecorreu"],
  date: ["fecha", "date", "dia", "data", "fechacita"],
  time: ["hora", "horainicio", "time", "horainici", "horacita"],
  service: ["servicio", "service", "servei", "tratamiento"],
  staff: ["profesional", "staff", "empleado", "empleada", "peluquero", "estilista", "professional"],
};

const squash = (text: string) => foldSearch(text).replace(/[^a-z0-9]/g, "");

/** Propone qué columna es cada campo a partir de la cabecera. Cada columna se usa una vez. */
export function suggestMapping(header: readonly string[], kind: ImportKind): ImportMapping {
  const keys = header.map(squash);
  const used = new Set<number>();
  const mapping: ImportMapping = {};
  for (const field of IMPORT_FIELDS[kind]) {
    const index = keys.findIndex((key, i) => !used.has(i) && SYNONYMS[field].includes(key));
    if (index >= 0) {
      mapping[field] = index;
      used.add(index);
    } else {
      mapping[field] = null;
    }
  }
  return mapping;
}

export type ImportErrorCode =
  | "name_missing"
  | "name_too_long"
  | "phone_invalid"
  | "email_invalid"
  | "date_invalid"
  | "time_invalid"
  | "past"
  | "service_unknown"
  | "staff_unknown";

export interface ImportRowError {
  /** Número de fila del archivo (la cabecera es la 1), como se ve en la hoja de cálculo. */
  row: number;
  code: ImportErrorCode;
}

export interface PlannedClient {
  row: number;
  name: string;
  phone: string;
  email: string | null;
}

export interface PlannedAppointment extends PlannedClient {
  startsAt: string;
  serviceId: string;
  staffId: string;
}

export interface ImportContext {
  timeZone: string;
  now: Temporal.Instant;
  services: readonly { id: string; name: string }[];
  staff: readonly { id: string; name: string }[];
  /** Móviles (E.164) que ya son clientes del salón. */
  existingPhones: ReadonlySet<string>;
  /** Para las filas sin servicio o sin profesional (o si no hay columna). */
  defaultServiceId: string | null;
  defaultStaffId: string | null;
}

export type ImportPlan =
  | { ok: false; reason: "missing_mapping"; fields: ImportField[] }
  | {
      ok: true;
      rows: number;
      clients: PlannedClient[];
      appointments: PlannedAppointment[];
      errors: ImportRowError[];
      /** Filas con un móvil que ya aparece antes en el archivo (clientes) y se saltan. */
      duplicatesInFile: number;
      /** Móviles que ya son clientes del salón: se reutilizan, sin cambiar su ficha. */
      existingClients: number;
      /** Clientes nuevos que se crearán (también los de las citas). */
      newClients: number;
    };

/** «2026-12-31», «31/12/2026», «31-12-26» o «31.12.2026» → «2026-12-31»; null si no existe. */
export function parseImportDate(value: string): string | null {
  const text = value.trim();
  let year: string;
  let month: string;
  let day: string;
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  const dmy = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(text);
  if (iso) {
    [, year = "", month = "", day = ""] = iso;
  } else if (dmy) {
    [, day = "", month = "", year = ""] = dmy;
    if (year.length === 2) year = `20${year}`;
  } else {
    return null;
  }
  try {
    return Temporal.PlainDate.from(
      { year: Number(year), month: Number(month), day: Number(day) },
      { overflow: "reject" },
    ).toString();
  } catch {
    return null;
  }
}

/** «9:30», «09:30», «9.30» o «09:30:00» → «09:30»; null si no es una hora. */
export function parseImportTime(value: string): string | null {
  const match = /^(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?$/.exec(value.trim());
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Ninguna celda útil pasa de aquí: se corta antes de aplicarle expresiones regulares. */
const CELL_MAX = 255;
const DATE_CELL_MAX = 40;
const TIME_CELL_MAX = 20;

function cellAt(row: readonly string[], index: number | null | undefined): string {
  return index === null || index === undefined ? "" : (row[index] ?? "").slice(0, CELL_MAX).trim();
}

/** Servicio o profesional por su nombre, sin tildes ni mayúsculas. */
function byName<T extends { id: string; name: string }>(
  items: readonly T[],
  name: string,
): T | null {
  const wanted = foldSearch(name).trim();
  return items.find((item) => foldSearch(item.name).trim() === wanted) ?? null;
}

/**
 * Valida cada fila y arma lo que se va a crear. `rows` son las filas de datos (sin la
 * cabecera); la primera es la fila 2 del archivo. Una fila con algún fallo no se importa y
 * se lista; las demás sí.
 */
export function buildImportPlan(
  kind: ImportKind,
  rows: readonly (readonly string[])[],
  mapping: ImportMapping,
  context: ImportContext,
): ImportPlan {
  const missing: ImportField[] = requiredImportFields(kind).filter(
    (field) => mapping[field] === null || mapping[field] === undefined,
  );
  if (kind === "appointments") {
    if (mapping.service == null && context.defaultServiceId === null) missing.push("service");
    if (mapping.staff == null && context.defaultStaffId === null) missing.push("staff");
  }
  if (missing.length > 0) return { ok: false, reason: "missing_mapping", fields: missing };

  const errors: ImportRowError[] = [];
  const clients: PlannedClient[] = [];
  const appointments: PlannedAppointment[] = [];
  const seenPhones = new Set<string>();
  const newPhones = new Set<string>();
  const existingSeen = new Set<string>();
  let duplicatesInFile = 0;

  rows.forEach((cells, offset) => {
    const row = offset + 2;
    const fail = (code: ImportErrorCode) => {
      errors.push({ row, code });
    };

    const name = cellAt(cells, mapping.name).replace(/\s+/g, " ");
    if (name === "") return fail("name_missing");
    if ([...name].length > IMPORT_NAME_MAX) return fail("name_too_long");
    const phone = normalizePhone(cellAt(cells, mapping.phone));
    if (!phone) return fail("phone_invalid");
    const emailText = cellAt(cells, mapping.email).toLowerCase();
    if (emailText !== "" && (emailText.length > 254 || !EMAIL.test(emailText))) {
      return fail("email_invalid");
    }
    const email = emailText === "" ? null : emailText;
    const person: PlannedClient = { row, name, phone, email };

    if (kind === "clients") {
      if (seenPhones.has(phone)) {
        duplicatesInFile += 1;
        return;
      }
      seenPhones.add(phone);
      if (context.existingPhones.has(phone)) existingSeen.add(phone);
      else newPhones.add(phone);
      clients.push(person);
      return;
    }

    // Citas: la fecha puede traer también la hora («31/12/2026 10:30»).
    let dateText = cellAt(cells, mapping.date);
    let timeText = cellAt(cells, mapping.time);
    // Una fecha u hora absurdamente larga no se analiza: evita expresiones regulares lentas.
    if (dateText.length > DATE_CELL_MAX) return fail("date_invalid");
    if (timeText.length > TIME_CELL_MAX) return fail("time_invalid");
    if (timeText === "") {
      const joined = /^(.*\S)[\sT]+(\d{1,2}[:.]\d{2}(?:[:.]\d{2})?)$/.exec(dateText);
      if (joined) {
        dateText = joined[1] ?? "";
        timeText = joined[2] ?? "";
      }
    }
    const date = parseImportDate(dateText);
    if (!date) return fail("date_invalid");
    const time = parseImportTime(timeText);
    if (!time) return fail("time_invalid");

    const serviceName = cellAt(cells, mapping.service);
    const service =
      serviceName === ""
        ? (context.services.find((s) => s.id === context.defaultServiceId) ?? null)
        : byName(context.services, serviceName);
    if (!service) return fail("service_unknown");
    const staffName = cellAt(cells, mapping.staff);
    const staff =
      staffName === ""
        ? (context.staff.find((s) => s.id === context.defaultStaffId) ?? null)
        : byName(context.staff, staffName);
    if (!staff) return fail("staff_unknown");

    const startsAt = localToInstant(date, time, context.timeZone);
    if (Temporal.Instant.compare(startsAt, context.now) <= 0) return fail("past");

    if (context.existingPhones.has(phone)) existingSeen.add(phone);
    else newPhones.add(phone);
    appointments.push({
      ...person,
      startsAt: startsAt.toString(),
      serviceId: service.id,
      staffId: staff.id,
    });
  });

  return {
    ok: true,
    rows: rows.length,
    clients,
    appointments,
    errors,
    duplicatesInFile,
    existingClients: existingSeen.size,
    newClients: newPhones.size,
  };
}
