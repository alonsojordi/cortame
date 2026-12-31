import "server-only";
import type { PanelSession } from "../auth/guard";

export const AUDIT_ACTIONS = [
  "export",
  "client_exported",
  "client_erased",
  "client_merged",
  "client_purged",
  "team_added",
  "team_removed",
  "team_role_changed",
  "staff_added",
  "staff_removed",
  "import",
  "import_undone",
  "deletion_requested",
  "deletion_cancelled",
  "service_added",
  "service_removed",
  "hours_changed",
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export type AuditWho =
  | { kind: "name"; name: string }
  | { kind: "role"; role: "owner" | "reception" | "staff" }
  | { kind: "system" }
  | { kind: "former" };

export interface AuditEntry {
  id: number;
  action: AuditAction;
  at: string;
  who: AuditWho;
}

export const AUDIT_LIMIT = 200;

function isAction(value: string): value is AuditAction {
  return (AUDIT_ACTIONS as readonly string[]).includes(value);
}

/**
 * Las últimas entradas del registro (RF-64). Solo las lee el propietario (RLS). El registro
 * guarda el id de la cuenta; aquí se convierte en el nombre del profesional o, si no lo tiene,
 * en el rol. Nunca se muestran correos ni datos de clientes.
 */
export async function getAuditEntries(
  session: Pick<PanelSession, "supabase">,
  salonId: string,
): Promise<AuditEntry[]> {
  const [log, members, staff] = await Promise.all([
    session.supabase
      .from("audit_log")
      .select("id, action, actor_id, created_at")
      .eq("salon_id", salonId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(AUDIT_LIMIT),
    session.supabase.from("memberships").select("user_id, role").eq("salon_id", salonId),
    session.supabase.from("staff").select("user_id, name").eq("salon_id", salonId),
  ]);
  const roles = new Map((members.data ?? []).map((m) => [m.user_id, m.role]));
  const names = new Map(
    (staff.data ?? []).flatMap((s) => (s.user_id ? [[s.user_id, s.name] as const] : [])),
  );

  return (log.data ?? []).flatMap((row) => {
    if (!isAction(row.action)) return [];
    let who: AuditWho;
    if (row.actor_id === null) who = { kind: "system" };
    else if (names.has(row.actor_id)) who = { kind: "name", name: names.get(row.actor_id) ?? "" };
    else if (roles.has(row.actor_id))
      who = { kind: "role", role: roles.get(row.actor_id) ?? "staff" };
    else who = { kind: "former" };
    return [{ id: row.id, action: row.action, at: row.created_at, who }];
  });
}
