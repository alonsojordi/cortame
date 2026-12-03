import { z } from "zod";

/** Lo mínimo y lo máximo que se busca. La base de datos repite el límite (ADR 0013). */
export const SALON_SEARCH_MIN = 2;
export const SALON_SEARCH_MAX = 60;

/**
 * Texto del buscador de salones (RF-3D). Quita los espacios de los lados y junta los de
 * en medio. Si no llega al mínimo, o se pasa, no se busca: el resultado es null.
 */
export const salonSearchSchema = z
  .string()
  .transform((value) => value.trim().replace(/\s+/g, " "))
  .pipe(z.string().min(SALON_SEARCH_MIN).max(SALON_SEARCH_MAX));

export function parseSalonSearch(value: unknown): string | null {
  const parsed = salonSearchSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** Largo máximo de una población en el filtro del listado. La base de datos recorta a 80. */
export const CITY_FILTER_MAX = 80;

/**
 * Población elegida en el listado de peluquerías. Quita los espacios de los lados y junta los
 * de en medio. Vacío, demasiado largo o con otro tipo de valor: sin filtro (null).
 */
export function parseCityFilter(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const city = value.trim().replace(/\s+/g, " ");
  return city.length >= 1 && city.length <= CITY_FILTER_MAX ? city : null;
}

/** Lo que el dueño envía al activar o quitar su salón del buscador. */
export const salonListedSchema = z.object({
  salonId: z.uuid(),
  listed: z.enum(["true", "false"]).transform((value) => value === "true"),
});

/** Cuántas sugerencias se enseñan como máximo mientras se escribe. */
export const SUGGESTIONS_MAX = 6;
/** De ellas, cuántas pueden ser poblaciones: el resto son peluquerías. */
const SUGGESTED_CITIES_MAX = 3;

export type PlaceSuggestion =
  | { kind: "city"; city: string; salons: number }
  | { kind: "salon"; slug: string; name: string; city: string | null };

function foldText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/ç/g, "c")
    .replace(/ñ/g, "n");
}

/**
 * Sugerencias del buscador mientras se escribe (RF-3D): primero las poblaciones que
 * empiezan por lo escrito (o lo contienen), después las peluquerías. Sin tildes ni
 * mayúsculas, igual que el buscador. Las poblaciones con más peluquerías van antes.
 */
export function buildSuggestions(
  term: string,
  cities: readonly { city: string; salons: number }[],
  salons: readonly { slug: string; name: string; city: string | null }[],
): PlaceSuggestion[] {
  const needle = foldText(term.trim());
  if (needle.length < SALON_SEARCH_MIN) return [];
  const matching = cities
    .map((entry) => ({ entry, at: foldText(entry.city).indexOf(needle) }))
    .filter(({ at }) => at >= 0)
    .sort((a, b) => (a.at === 0 ? 0 : 1) - (b.at === 0 ? 0 : 1) || b.entry.salons - a.entry.salons)
    .slice(0, SUGGESTED_CITIES_MAX)
    .map(({ entry }): PlaceSuggestion => ({
      kind: "city",
      city: entry.city,
      salons: entry.salons,
    }));
  const places = salons.map((salon): PlaceSuggestion => ({
    kind: "salon",
    slug: salon.slug,
    name: salon.name,
    city: salon.city,
  }));
  return [...matching, ...places].slice(0, SUGGESTIONS_MAX);
}
