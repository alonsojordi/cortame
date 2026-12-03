import { hasLocale } from "next-intl";
import { getPathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { bookingPath } from "@/server/booking/paths";
import { suggestPlaces } from "@/server/directory/suggestions";

/**
 * Sugerencias del buscador (RF-3D). Solo datos públicos de salones que han elegido aparecer.
 * Devuelve ya la dirección a la que lleva cada sugerencia, en el idioma pedido. Sin caché y
 * sin registrar lo escrito (RNF-41).
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const lang = params.get("l");
  const locale = hasLocale(routing.locales, lang) ? lang : routing.defaultLocale;
  const suggestions = await suggestPlaces(params.get("q"));
  const body = suggestions.map((item) =>
    item.kind === "city"
      ? {
          kind: "city" as const,
          label: item.city,
          salons: item.salons,
          href: getPathname({ href: { pathname: "/buscar", query: { q: item.city } }, locale }),
        }
      : {
          kind: "salon" as const,
          label: item.name,
          city: item.city,
          href: bookingPath(locale, item.slug),
        },
  );
  return Response.json(
    { suggestions: body },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
