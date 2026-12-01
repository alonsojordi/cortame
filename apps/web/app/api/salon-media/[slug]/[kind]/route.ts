import { createSupabaseAdminClient } from "@/server/supabase/admin";
import { isImageKind, MEDIA_BUCKET, mediaVersion } from "@/server/share/media";

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Logotipo o portada de un salón (RF-30). El bucket es privado: la imagen sale de nuestro
 * dominio y la CSP (`img-src 'self'`) sigue sin dejar cargar nada de fuera. Solo sirve las
 * imágenes que el salón tiene guardadas en su ficha.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string; kind: string }> },
) {
  const { slug, kind } = await params;
  if (!isImageKind(kind) || slug.length < 3 || slug.length > 60 || !SLUG_RE.test(slug)) {
    return new Response(null, { status: 404 });
  }
  const supabase = createSupabaseAdminClient();
  if (!supabase) return new Response(null, { status: 404 });

  const { data: salon } = await supabase
    .from("salons")
    .select("logo_path, cover_path")
    .eq("slug", slug)
    .maybeSingle();
  const path = kind === "logo" ? salon?.logo_path : salon?.cover_path;
  if (!path) return new Response(null, { status: 404 });

  const { data, error } = await supabase.storage.from(MEDIA_BUCKET).download(path);
  if (error || !data) return new Response(null, { status: 404 });

  // Solo es inmutable si la dirección trae la versión vigente; sin ella, caché corta.
  const versioned = new URL(request.url).searchParams.get("v") === mediaVersion(path);
  return new Response(data, {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": versioned ? "public, max-age=31536000, immutable" : "public, max-age=300",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
