import "server-only";
import { parseCityFilter, parseSalonSearch } from "@cortame/core";
import { isTestModeFromProcess } from "../env/test-mode";
import { createSupabaseAdminClient } from "../supabase/admin";
import type { PanelSession } from "../auth/guard";

export interface DirectorySalon {
  slug: string;
  name: string;
  address: string | null;
}

export interface ListedSalon extends DirectorySalon {
  /** Población, sacada de la dirección (ADR 0026). */
  city: string | null;
}

export interface SalonCity {
  city: string;
  salons: number;
}

/**
 * Buscador de salones para clientes (RF-3D, ADR 0013). public.search_salons solo devuelve
 * los salones que han elegido aparecer, y solo nombre, dirección y enlace. Lo llama el
 * servidor con la clave secreta, porque anon no puede ejecutarla. null = no se ha buscado.
 * Lo que escribe el cliente no se guarda ni se registra (RNF-41).
 */
export async function searchSalons(query: unknown): Promise<DirectorySalon[] | null> {
  const term = parseSalonSearch(query);
  if (!term) return null;
  const supabase = createSupabaseAdminClient();
  if (!supabase) return [];
  const { data, error } = await supabase.rpc("search_salons", {
    p_query: term,
    // Los salones de la demo, solo en la web de prueba (ADR 0010, ADR 0012).
    p_include_demo: isTestModeFromProcess(),
  });
  if (error || !data) return [];
  return data.map((row) => ({ slug: row.slug, name: row.name, address: row.address ?? null }));
}

/**
 * Listado público de peluquerías (RF-3D, ADR 0026): los mismos salones y los mismos datos que
 * el buscador, con o sin filtro de población. Lo llama el servidor con la clave secreta
 * (anon no puede ejecutarlo). Lo que elige quien mira no se guarda ni se registra (RNF-41).
 */
export async function listSalons(city: unknown): Promise<ListedSalon[]> {
  const supabase = createSupabaseAdminClient();
  if (!supabase) return [];
  const { data, error } = await supabase.rpc("list_salons", {
    p_city: parseCityFilter(city) ?? undefined,
    p_include_demo: isTestModeFromProcess(),
  });
  if (error || !data) return [];
  return data.map((row) => ({
    slug: row.slug,
    name: row.name,
    address: row.address ?? null,
    city: row.city ?? null,
  }));
}

/** Poblaciones con peluquerías visibles y cuántas hay en cada una, para el filtro. */
export async function listSalonCities(): Promise<SalonCity[]> {
  const supabase = createSupabaseAdminClient();
  if (!supabase) return [];
  const { data, error } = await supabase.rpc("list_salon_cities", {
    p_include_demo: isTestModeFromProcess(),
  });
  if (error || !data) return [];
  return data.map((row) => ({ city: row.city, salons: row.salons }));
}

/** Si el salón sale en el buscador. RLS: solo lo ve quien es miembro. */
export async function getSalonListed(session: PanelSession, salonId: string): Promise<boolean> {
  const { data } = await session.supabase
    .from("salons")
    .select("listed")
    .eq("id", salonId)
    .maybeSingle();
  return data?.listed ?? false;
}
