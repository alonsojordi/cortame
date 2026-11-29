import "server-only";
import { getDemoSalonIds } from "../demo/queries";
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
  /** null en la administración demo: no se cuentan las cuentas reales. */
  accounts: number | null;
  salons: AdminSalonRow[];
}

const count = (value: { count: number }[] | null | undefined) => value?.[0]?.count ?? 0;

/**
 * Resumen de la plataforma: salones con sus números y total de cuentas. Sin datos
 * personales: ni correos de las cuentas ni datos de los clientes de los salones (RGPD).
 * Devuelve null si falta la clave secreta.
 *
 * Con { demo: true } (administrador demo, ADR 0012) solo lee los salones demo y no cuenta
 * las cuentas: nunca se le muestra nada de los salones o las personas reales.
 */
export async function getAdminOverview(
  { demo }: { demo: boolean } = { demo: false },
): Promise<AdminOverview | null> {
  const admin = createSupabaseAdminClient();
  if (!admin) return null;

  const demoIds = demo ? await getDemoSalonIds() : null;
  if (demo && demoIds === null) return null;

  let query = admin
    .from("salons")
    .select("id, name, slug, created_at, memberships(count), staff(count), services(count)")
    .order("created_at", { ascending: false })
    .limit(500);
  if (demoIds !== null) query = query.in("id", demoIds);

  const [salons, users] = await Promise.all([
    query,
    demo ? null : admin.auth.admin.listUsers({ page: 1, perPage: 1 }),
  ]);
  if (salons.error || users?.error) return null;

  return {
    accounts: users ? users.data.total : null,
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
