import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { getAuditEntries } from "./audit";

/** Un cliente de Supabase de pega: cada tabla devuelve sus filas, y los filtros no hacen nada. */
function fakeSupabase(tables: Record<string, unknown[]>) {
  return {
    from(table: string) {
      const chain: Record<string, unknown> = {};
      for (const method of ["select", "eq", "order", "limit"]) chain[method] = () => chain;
      chain.then = (resolve: (value: unknown) => void) =>
        resolve({ data: tables[table] ?? [], error: null });
      return chain;
    },
  } as never;
}

describe("getAuditEntries", () => {
  it("convierte la cuenta en nombre, rol, automático o cuenta que ya no está", async () => {
    const supabase = fakeSupabase({
      audit_log: [
        { id: 5, action: "export", actor_id: "owner-1", created_at: "2026-12-03T10:00:00Z" },
        { id: 4, action: "team_added", actor_id: "toni-1", created_at: "2026-12-02T10:00:00Z" },
        { id: 3, action: "client_purged", actor_id: null, created_at: "2026-12-01T10:00:00Z" },
        { id: 2, action: "staff_removed", actor_id: "gone-1", created_at: "2026-11-30T10:00:00Z" },
        { id: 1, action: "inventada", actor_id: "owner-1", created_at: "2026-11-29T10:00:00Z" },
      ],
      memberships: [
        { user_id: "owner-1", role: "owner" },
        { user_id: "toni-1", role: "staff" },
      ],
      staff: [
        { user_id: "toni-1", name: "Toni" },
        { user_id: null, name: "Sin cuenta" },
      ],
    });
    const entries = await getAuditEntries({ supabase }, "salon-1");
    expect(entries.map((e) => [e.id, e.action, e.who])).toEqual([
      [5, "export", { kind: "role", role: "owner" }],
      [4, "team_added", { kind: "name", name: "Toni" }],
      [3, "client_purged", { kind: "system" }],
      [2, "staff_removed", { kind: "former" }],
    ]);
  });

  it("sin filas devuelve una lista vacía", async () => {
    expect(await getAuditEntries({ supabase: fakeSupabase({}) }, "salon-1")).toEqual([]);
  });
});
