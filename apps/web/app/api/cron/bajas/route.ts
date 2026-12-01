import { timingSafeEqual } from "node:crypto";
import { executeSalonDeletion } from "@/server/deletion/execute";
import { createSupabaseAdminClient } from "@/server/supabase/admin";

/**
 * Tarea programada de Vercel (vercel.json): una vez al día ejecuta las bajas de salón cuya
 * espera ha terminado (RF-65). Vercel la llama con `Authorization: Bearer <CRON_SECRET>`
 * (https://vercel.com/docs/cron-jobs/manage-cron-jobs#securing-cron-jobs). Sin CRON_SECRET
 * configurado, o con otra clave, responde 404 como si la ruta no existiera. Devuelve solo
 * cuántas bajas hizo, nunca ids ni datos.
 */
export const dynamic = "force-dynamic";

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET ?? "";
  if (secret.length < 16) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function GET(request: Request) {
  if (!authorized(request)) return new Response(null, { status: 404 });
  const admin = createSupabaseAdminClient();
  if (!admin) return Response.json({ error: "not configured" }, { status: 503 });

  const { data: due, error } = await admin.rpc("due_salon_deletions");
  if (error || !due) return Response.json({ error: "failed" }, { status: 500 });

  let executed = 0;
  let failed = 0;
  for (const salonId of due) {
    const result = await executeSalonDeletion(salonId);
    if (result.ok) executed += 1;
    else failed += 1;
  }
  return Response.json({ due: due.length, executed, failed }, { status: failed > 0 ? 500 : 200 });
}
