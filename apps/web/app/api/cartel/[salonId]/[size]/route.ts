import { LOCALES } from "@cortame/i18n";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { bookingPath } from "@/server/booking/paths";
import { serverEnv } from "@/server/env";
import { buildPoster, isPosterSize } from "@/server/share/poster";
import { loadPosterFonts } from "@/server/share/poster-fonts";
import { markSetupStep } from "@/server/salons/setup";
import { createSupabaseServerClient } from "@/server/supabase/server";

/** Idiomas del cartel: los de las tipografías latinas autoalojadas (el árabe no cabe en ellas). */
const POSTER_LOCALES = ["es", "ca", "en", "de"] as const;

/**
 * Cartel imprimible en PDF, A4 o A5 (RF-30). Solo para miembros del salón: la RLS de salons
 * decide qué salones ve la persona, y sin sesión o sin pertenencia la respuesta es 404.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ salonId: string; size: string }> },
) {
  const { salonId, size } = await params;
  const notFound = () => new Response(null, { status: 404 });
  if (!z.uuid().safeParse(salonId).success || !isPosterSize(size)) return notFound();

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

  const requested = new URL(request.url).searchParams.get("lang") ?? salon.default_locale;
  const locale = (POSTER_LOCALES as readonly string[]).includes(requested) ? requested : "es";
  // Comprobación para el tipo: `locale` es siempre uno de LOCALES.
  const messagesLocale = LOCALES.find((l) => l === locale) ?? "es";
  const t = await getTranslations({ locale: messagesLocale, namespace: "share.poster" });

  const site = serverEnv().SITE_URL;
  const qrUrl = new URL(bookingPath(messagesLocale, salon.slug, { o: "cartel" }), site);
  const shownUrl = new URL(bookingPath(messagesLocale, salon.slug), site);

  const pdf = await buildPoster(
    {
      size,
      salonName: salon.name,
      qrUrl: qrUrl.toString(),
      shownUrl: `${shownUrl.host}${shownUrl.pathname}`,
      texts: {
        title: t("title"),
        free: t("free"),
        busy: t("busy"),
        chosen: t("chosen"),
        scan: t("scan"),
      },
    },
    await loadPosterFonts(),
  );
  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="cartel-${salon.slug}-${size}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
