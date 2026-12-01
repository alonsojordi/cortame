import "server-only";
import { BOOKING_ORIGINS, type BookingOrigin, Temporal } from "@cortame/core";
import type { PanelSession } from "../auth/guard";
import { uuidSchema } from "../salons/queries";

export interface SalonIdentity {
  slug: string;
  address: string | null;
  instagram: string | null;
  cancellationPolicy: string | null;
  logo: { path: string; alt: string } | null;
  cover: { path: string; alt: string } | null;
}

/** La identidad del salón para el panel. La RLS solo deja leerla a sus miembros. */
export async function getSalonIdentity(
  session: PanelSession,
  salonId: string,
): Promise<SalonIdentity | null> {
  if (!uuidSchema.safeParse(salonId).success) return null;
  const { data } = await session.supabase
    .from("salons")
    .select(
      "slug, address, instagram, cancellation_policy, logo_path, logo_alt, cover_path, cover_alt",
    )
    .eq("id", salonId)
    .maybeSingle();
  if (!data) return null;
  return {
    slug: data.slug,
    address: data.address,
    instagram: data.instagram,
    cancellationPolicy: data.cancellation_policy,
    logo: data.logo_path && data.logo_alt ? { path: data.logo_path, alt: data.logo_alt } : null,
    cover:
      data.cover_path && data.cover_alt ? { path: data.cover_path, alt: data.cover_alt } : null,
  };
}

export const VISIT_DAYS = 30;

export type VisitStats = Record<BookingOrigin, number>;

/** Visitas de los últimos 30 días por origen. Solo el owner las ve (RLS de salon_visits). */
export async function getVisitStats(
  session: PanelSession,
  salonId: string,
  timeZone: string,
): Promise<VisitStats> {
  const stats = Object.fromEntries(BOOKING_ORIGINS.map((o) => [o, 0])) as VisitStats;
  const since = Temporal.Now.instant()
    .toZonedDateTimeISO(timeZone)
    .toPlainDate()
    .subtract({ days: VISIT_DAYS - 1 });
  const { data } = await session.supabase
    .from("salon_visits")
    .select("origin, visits")
    .eq("salon_id", salonId)
    .gte("day", since.toString());
  for (const row of data ?? []) {
    if ((BOOKING_ORIGINS as readonly string[]).includes(row.origin)) {
      stats[row.origin as BookingOrigin] += row.visits;
    }
  }
  return stats;
}
