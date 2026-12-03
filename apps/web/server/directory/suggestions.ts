import "server-only";
import {
  buildSuggestions,
  foldSearch,
  parseSalonSearch,
  type PlaceSuggestion,
} from "@cortame/core";
import { listSalonCities, listSalons } from "./queries";

/**
 * Sugerencias del buscador mientras se escribe (RF-3D): poblaciones y peluquerías visibles
 * que encajan con lo escrito. Salen de los mismos datos públicos que el listado (ADR 0026);
 * lo escrito no se guarda ni se registra (RNF-41).
 */
export async function suggestPlaces(query: unknown): Promise<PlaceSuggestion[]> {
  const term = parseSalonSearch(query);
  if (!term) return [];
  const needle = foldSearch(term);
  const [cities, salons] = await Promise.all([listSalonCities(), listSalons(null)]);
  const named = salons.filter((salon) => foldSearch(salon.name).includes(needle));
  return buildSuggestions(term, cities, named);
}
