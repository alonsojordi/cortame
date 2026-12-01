import "server-only";
import { z } from "zod";
import type { PanelSession } from "../auth/guard";

/** Cuánto vale una exportación para poder pedir la baja (la base de datos lo exige igual). */
export const EXPORT_VALID_DAYS = 7;
export const WAIT_OPTIONS = [1, 7, 14, 30] as const;

export interface PendingDeletion {
  receiptId: string;
  scheduledAt: string;
  waitDays: number;
  /** La espera ya ha terminado: se borra en la próxima ejecución o cuando el propietario quiera. */
  due: boolean;
}

/** La baja pedida y aún no ejecutada. Solo la lee el propietario (RLS). */
export async function getPendingDeletion(
  session: Pick<PanelSession, "supabase">,
  salonId: string,
): Promise<PendingDeletion | null> {
  const { data } = await session.supabase
    .from("salon_deletions")
    .select("receipt_id, scheduled_at, wait_days")
    .eq("salon_id", salonId)
    .maybeSingle();
  if (!data) return null;
  return {
    receiptId: data.receipt_id,
    scheduledAt: data.scheduled_at,
    waitDays: data.wait_days,
    due: new Date(data.scheduled_at).getTime() <= Date.now(),
  };
}

/** ¿Hay una exportación completa de los últimos 7 días? (RF-62) */
export async function hasRecentExport(
  session: Pick<PanelSession, "supabase">,
  salonId: string,
): Promise<boolean> {
  const since = new Date(Date.now() - EXPORT_VALID_DAYS * 24 * 3_600_000).toISOString();
  const { data } = await session.supabase
    .from("audit_log")
    .select("id")
    .eq("salon_id", salonId)
    .eq("action", "export")
    .gte("created_at", since)
    .limit(1);
  return Boolean(data && data.length > 0);
}

const receiptSchema = z.object({
  id: z.uuid(),
  status: z.enum(["pending", "cancelled", "executed"]),
  salon_ref: z.string().nullable(),
  requested_at: z.string(),
  scheduled_at: z.string(),
  cancelled_at: z.string().nullable(),
  executed_at: z.string().nullable(),
  clients_deleted: z.number().nullable(),
  appointments_deleted: z.number().nullable(),
  services_deleted: z.number().nullable(),
  staff_deleted: z.number().nullable(),
  fingerprint: z.string().nullable(),
});

export type DeletionReceipt = z.infer<typeof receiptSchema>;

/** El justificante de una baja, para la página pública de verificación. Sin datos personales. */
export async function getDeletionReceipt(
  supabase: PanelSession["supabase"],
  id: string,
): Promise<DeletionReceipt | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const { data, error } = await supabase.rpc("verify_deletion_receipt", { p_id: id });
  if (error || !data) return null;
  const parsed = receiptSchema.safeParse(data);
  return parsed.success ? parsed.data : null;
}
