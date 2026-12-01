/**
 * Una cita puede llevar varios servicios (RF-15). Donde la interfaz enseña "el servicio" de la
 * cita, se enseñan todos, en el orden en que se hacen, y los profesionales sin repetir.
 */
interface ItemLike {
  position: number;
  service_name: string;
  staff?: { name: string } | null;
}

export interface DescribedItems {
  serviceName: string;
  staffName: string;
  count: number;
}

export function describeItems(items: readonly ItemLike[]): DescribedItems {
  const sorted = [...items].sort((a, b) => a.position - b.position);
  const staff = sorted.flatMap((i) => (i.staff?.name ? [i.staff.name] : []));
  return {
    serviceName: sorted.map((i) => i.service_name).join(" + "),
    staffName: [...new Set(staff)].join(", "),
    count: sorted.length,
  };
}
