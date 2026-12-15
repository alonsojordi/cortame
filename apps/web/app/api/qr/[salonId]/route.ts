import { z } from "zod";
import { qrSvg } from "@/lib/qr";
import { bookingPath } from "@/server/booking/paths";
import { serverEnv } from "@/server/env";
import { markSetupStep } from "@/server/salons/setup";
import { createSupabaseServerClient } from "@/server/supabase/server";

/**
 * QR de la página de reservas como SVG para descargar (RF-30). Solo para miembros del salón.
 * Lleva el origen «cartel»: quien lo imprima o lo ponga en un vinilo se cuenta aparte.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ salonId: string }> }) {
  const { salonId } = await params;
  const notFound = () => new Response(null, { status: 404 });
  if (!z.uuid().safeParse(salonId).success) return notFound();

  const supabase = await createSupabaseServerClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return notFound();
  const { data: salon } = await supabase
    .from("salons")
    .select("name, slug, default_locale")
    .eq("id", salonId)
    .maybeSingle();
  if (!salon) return notFound();
  // Primeros pasos (RF-47): descargar el QR o el cartel cuenta como compartir.
  await markSetupStep(supabase, salonId, "shared");

  const url = new URL(
    bookingPath(salon.default_locale, salon.slug, { o: "cartel" }),
    serverEnv().SITE_URL,
  );
  const svg = qrSvg(url.toString(), {
    title: salon.name,
    color: "#1D2B36",
    background: "#FFFFFF",
  });
  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Content-Disposition": `attachment; filename="qr-${salon.slug}.svg"`,
      "Cache-Control": "private, no-store",
    },
  });
}
