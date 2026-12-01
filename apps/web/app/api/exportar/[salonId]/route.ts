import { Temporal } from "@cortame/core";
import { z } from "zod";
import { ownerMfaRequirement } from "@/server/auth/mfa";
import { loadSalonExportData } from "@/server/export/queries";
import { buildSalonExport } from "@/server/export/salon-export";
import { createZip } from "@/server/export/zip";
import { getSalonAccess } from "@/server/salons/queries";
import { createSupabaseServerClient } from "@/server/supabase/server";

/**
 * Exportación completa del salón en un ZIP (RF-62; RGPD art. 20). Solo el propietario, con el
 * segundo factor verificado si lo tiene: son datos personales de todos sus clientes. Toda
 * descarga queda en el registro de auditoría (RF-64) y, si no se puede apuntar, no se entrega.
 * El nombre del archivo no lleva datos personales ni el nombre del salón.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ salonId: string }> }) {
  const { salonId } = await params;
  const notFound = () => new Response(null, { status: 404 });
  if (!z.uuid().safeParse(salonId).success) return notFound();

  const supabase = await createSupabaseServerClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return notFound();
  const mfa = await ownerMfaRequirement(supabase, claims.claims);
  if (mfa === "verify" || mfa === "enroll") return new Response(null, { status: 403 });
  const session = { supabase, userId: claims.claims.sub };
  const salon = await getSalonAccess(session, salonId);
  if (!salon) return notFound();
  if (salon.role !== "owner") return new Response(null, { status: 403 });

  // Una exportación por minuto y salón: leer y comprimir todo es caro y no hay motivo para repetirlo.
  const since = new Date(Date.now() - 60_000).toISOString();
  const { data: recent } = await supabase
    .from("audit_log")
    .select("id")
    .eq("salon_id", salon.id)
    .eq("action", "export")
    .gte("created_at", since)
    .limit(1);
  if (recent && recent.length > 0) {
    return new Response(null, { status: 429, headers: { "Retry-After": "60" } });
  }

  const data = await loadSalonExportData(supabase, salon.id);
  if (!data) return new Response(null, { status: 500 });

  // Primero se apunta y luego se entrega: sin registro no hay descarga.
  const { error } = await supabase.rpc("record_audit", {
    p_salon_id: salon.id,
    p_action: "export",
  });
  if (error) return new Response(null, { status: 500 });

  const now = Temporal.Now.instant();
  const files = buildSalonExport(data, now);
  const zip = createZip(files, new Date(now.epochMilliseconds));
  const day = now.toZonedDateTimeISO(salon.timeZone).toPlainDate().toString();
  return new Response(new Uint8Array(zip), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="cortame-datos-${day}.zip"`,
      "Cache-Control": "private, no-store",
    },
  });
}
