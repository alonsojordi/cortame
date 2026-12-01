import "server-only";
import { parseBookingOrigin } from "@cortame/core";
import { createSupabaseAdminClient } from "../supabase/admin";

/** Rastreadores y previsualizadores habituales: no son clientes. */
const BOT_RE = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|curl|wget/i;

/**
 * Cuenta una visita a la página del salón por su origen (`?o=`, RF-3A). Solo un contador por día
 * y origen: sin cookies, sin IP, sin agente de usuario y sin ningún dato personal.
 * Los robots y las precargas del navegador no cuentan. Nunca rompe la página si falla.
 */
export async function recordSalonVisit(
  salonId: string,
  rawOrigin: unknown,
  headers: Headers,
): Promise<void> {
  if (headers.get("next-router-prefetch") || headers.get("purpose") === "prefetch") return;
  if (BOT_RE.test(headers.get("user-agent") ?? "")) return;
  const supabase = createSupabaseAdminClient();
  if (!supabase) return;
  try {
    await supabase.rpc("record_salon_visit", {
      p_salon_id: salonId,
      p_origin: parseBookingOrigin(rawOrigin),
    });
  } catch {
    // Contar es secundario: un fallo no se muestra al cliente.
  }
}
