/**
 * Datos para "repetir mi última cita" (RF-39): el mismo servicio (o servicios) y el mismo
 * profesional, como parámetros de la página de reserva. Solo ids del salón: ningún dato personal.
 * Si el profesional ya no existe o no hace el servicio, la página de reserva vuelve a preguntar.
 */
export interface RepeatItem {
  position: number;
  service_id: string | null;
  staff_id: string | null;
}

export type RepeatQuery = Record<string, string>;

export function repeatQuery(items: readonly RepeatItem[]): RepeatQuery | null {
  const sorted = [...items].sort((a, b) => a.position - b.position);
  const serviceIds = sorted.map((i) => i.service_id);
  if (sorted.length === 0 || serviceIds.some((id) => id === null)) return null;
  const staffIds = [...new Set(sorted.map((i) => i.staff_id))];
  const query: RepeatQuery =
    sorted.length === 1 ? { servicio: serviceIds[0] ?? "" } : { servicios: serviceIds.join(",") };
  if (staffIds.length === 1 && staffIds[0]) query["profesional"] = staffIds[0];
  return query;
}
