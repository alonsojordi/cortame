import { Temporal } from "@cortame/core";
import { z } from "zod";
import { ownerMfaRequirement } from "@/server/auth/mfa";
import { getClientFile, listAllClientAppointments } from "@/server/clients/queries";
import { getSalonAccess } from "@/server/salons/queries";
import { createSupabaseServerClient } from "@/server/supabase/server";

/**
 * Exportar los datos de un cliente (RGPD art. 15 y 20; RF-60): su ficha, sus citas y sus
 * notas en JSON, para entregárselos. Solo propietario y recepción. El nombre del archivo no
 * lleva datos personales.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ salonId: string; clientId: string }> },
) {
  const { salonId, clientId } = await params;
  const notFound = () => new Response(null, { status: 404 });
  if (!z.uuid().safeParse(salonId).success || !z.uuid().safeParse(clientId).success) {
    return notFound();
  }
  const supabase = await createSupabaseServerClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return notFound();
  // Igual que el panel: un propietario con MFA sin verificar no descarga datos personales.
  const mfa = await ownerMfaRequirement(supabase, claims.claims);
  if (mfa === "verify" || mfa === "enroll") return new Response(null, { status: 403 });
  const session = { supabase, userId: claims.claims.sub };
  const salon = await getSalonAccess(session, salonId);
  if (!salon) return notFound();
  if (salon.role === "staff") return new Response(null, { status: 403 });
  const file = await getClientFile(session, salon.id, clientId);
  if (!file) return notFound();
  const appointments = await listAllClientAppointments(session, salon.id, file.id);

  // Toda exportación de datos personales queda apuntada (RF-64): sin registro, no se entrega.
  const { error: auditError } = await supabase.rpc("record_audit", {
    p_salon_id: salon.id,
    p_action: "client_exported",
  });
  if (auditError) return new Response(null, { status: 500 });

  const local = (instant: Temporal.Instant) =>
    instant.toZonedDateTimeISO(salon.timeZone).toString({ timeZoneName: "never" });
  const body = {
    exportedAt: Temporal.Now.instant().toString(),
    salon: salon.name,
    client: {
      name: file.name,
      phone: file.phone,
      email: file.email,
      language: file.locale,
      privateNotes: file.notes,
      createdAt: file.createdAt.toString(),
      erased: file.erased,
    },
    appointments: appointments.map((a) => ({
      start: local(a.startsAt),
      end: local(a.endsAt),
      status: a.status,
      origin: a.source,
      service: a.serviceName,
      professional: a.staffName,
      contactName: a.contactName,
      contactEmail: a.contactEmail,
    })),
    technicalNotes: file.technicalNotes.map((n) => ({
      date: n.createdAt.toString(),
      text: n.body,
    })),
  };
  return new Response(JSON.stringify(body, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="cliente-${clientId.slice(0, 8)}.json"`,
      "Cache-Control": "private, no-store",
    },
  });
}
