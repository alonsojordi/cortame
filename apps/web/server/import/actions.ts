"use server";

import { suggestMapping } from "@cortame/core";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { redirect } from "@/i18n/navigation";
import { requirePanelSession } from "../auth/guard";
import { getSalonAccess } from "../salons/queries";
import { isFailure, planImport, readImportFile } from "./prepare";
import type {
  ImportConflictCode,
  ImportDone,
  ImportFailure,
  ImportFileInfo,
  ImportPreview,
} from "./types";

/**
 * Importar clientes y citas futuras desde un CSV (RF-63, ADR 0023): leer el archivo y proponer
 * el mapeo, ver la vista previa y, solo entonces, importar. Las tres vuelven a validar todo en
 * el servidor. La importación entera la hace una función de Postgres en una transacción.
 */

/** Paso 1: lee el archivo y propone qué columna es cada dato. */
export async function inspectImport(input: unknown): Promise<ImportFileInfo | ImportFailure> {
  const file = await readImportFile(input);
  if (isFailure(file)) return file;
  return {
    ok: true,
    header: file.header,
    rows: file.rows.length,
    suggested: suggestMapping(file.header, file.kind),
  };
}

/** Paso 2: qué se crearía y qué filas fallan, sin tocar nada. */
export async function previewImport(input: unknown): Promise<ImportPreview | ImportFailure> {
  const planned = await planImport(input);
  if (isFailure(planned)) return planned;
  const { file, plan } = planned;
  return {
    ok: true,
    kind: file.kind,
    toCreate: file.kind === "clients" ? plan.clients.length : plan.appointments.length,
    newClients: plan.newClients,
    existingClients: plan.existingClients,
    duplicatesInFile: plan.duplicatesInFile,
    errors: plan.errors,
  };
}

const CONFLICT_CODES: readonly string[] = ["overlap", "past", "service", "invalid"];

function isConflictCode(value: unknown): value is ImportConflictCode {
  return typeof value === "string" && CONFLICT_CODES.includes(value);
}

/** Paso 3: importa de verdad. Las citas que chocan no se fuerzan: se devuelven en la lista. */
export async function runImport(input: unknown): Promise<ImportDone | ImportFailure> {
  const planned = await planImport(input);
  if (isFailure(planned)) return planned;
  const { file, plan } = planned;
  const rows =
    file.kind === "clients"
      ? plan.clients.map((c) => ({ row: c.row, name: c.name, phone: c.phone, email: c.email }))
      : plan.appointments.map((a) => ({
          row: a.row,
          name: a.name,
          phone: a.phone,
          email: a.email,
          starts_at: a.startsAt,
          service_id: a.serviceId,
          staff_id: a.staffId,
        }));
  if (rows.length === 0) return { ok: false, problem: "empty" };

  const { data, error } = await file.session.supabase.rpc("import_data", {
    p_salon_id: file.salon.id,
    p_kind: file.kind,
    p_rows: rows,
  });
  if (error) {
    return { ok: false, problem: error.code === "42501" ? "forbidden" : "error" };
  }
  const result = z
    .object({
      clients_created: z.number().int(),
      appointments_created: z.number().int(),
      conflicts: z.array(z.object({ row: z.number().int(), code: z.string() })),
    })
    .safeParse(data);
  if (!result.success) return { ok: false, problem: "error" };
  return {
    ok: true,
    kind: file.kind,
    clientsCreated: result.data.clients_created,
    appointmentsCreated: result.data.appointments_created,
    conflicts: result.data.conflicts.flatMap((c) =>
      isConflictCode(c.code) ? [{ row: c.row, code: c.code }] : [],
    ),
    errors: plan.errors,
  };
}

/** Deshacer una importación (formulario de «Importaciones anteriores»). */
export async function undoImport(formData: FormData): Promise<void> {
  const session = await requirePanelSession();
  const locale = await getLocale();
  const ids = z
    .object({ salonId: z.uuid(), batchId: z.uuid() })
    .safeParse({ salonId: formData.get("salonId"), batchId: formData.get("batchId") });
  if (!ids.success) return redirect({ href: "/panel", locale });
  const salon = await getSalonAccess(session, ids.data.salonId);
  if (!salon) return redirect({ href: "/panel", locale });
  const page = `/panel/salones/${salon.id}/datos/importar`;

  const { data, error } = await session.supabase.rpc("undo_import", {
    p_salon_id: salon.id,
    p_batch_id: ids.data.batchId,
  });
  const result = z
    .object({ appointments_removed: z.number().int(), clients_removed: z.number().int() })
    .safeParse(data);
  if (error || !result.success) {
    const problem = error?.code === "42501" ? "forbidden" : "error";
    return redirect({ href: `${page}?error=${problem}`, locale });
  }
  const { appointments_removed: appointments, clients_removed: clients } = result.data;
  redirect({ href: `${page}?deshecho=${appointments}-${clients}`, locale });
}
