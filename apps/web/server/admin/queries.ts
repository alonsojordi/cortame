import "server-only";
import { createSupabaseAdminClient } from "../supabase/admin";

export interface AdminSalonRow {
  id: string;
  name: string;
  slug: string;
  createdAt: string;
  members: number;
  staff: number;
  services: number;
}

export interface AdminOverview {
  accounts: number;
  salons: AdminSalonRow[];
}

const count = (value: { count: number }[] | null | undefined) => value?.[0]?.count ?? 0;

/**
 * Resumen de la plataforma: salones con sus números y total de cuentas. Sin datos
 * personales: ni correos de las cuentas ni datos de los clientes de los salones (RGPD).
 * Devuelve null si falta la clave secreta.
 */
export async function getAdminOverview(): Promise<AdminOverview | null> {
  const admin = createSupabaseAdminClient();
  if (!admin) return null;

  const [salons, users] = await Promise.all([
    admin
      .from("salons")
      .select("id, name, slug, created_at, memberships(count), staff(count), services(count)")
      .order("created_at", { ascending: false })
      .limit(500),
    admin.auth.admin.listUsers({ page: 1, perPage: 1 }),
  ]);
  if (salons.error || users.error) return null;

  return {
    accounts: users.data.total,
    salons: salons.data.map((s) => ({
      id: s.id,
      name: s.name,
      slug: s.slug,
      createdAt: s.created_at,
      members: count(s.memberships),
      staff: count(s.staff),
      services: count(s.services),
    })),
  };
}
