import "server-only";
import { assignStaffColors } from "@cortame/core";
import type { PanelSession } from "../auth/guard";
import { uuidSchema } from "../salons/queries";
import type { StaffFormValues } from "./actions";

export interface StaffRow {
  id: string;
  name: string;
  active: boolean;
  /** Color elegido (0 a 5); null = automático. */
  color: number | null;
  services: { serviceId: string; extraMinutes: number }[];
}

const STAFF_COLUMNS = "id, name, active, color, staff_services(service_id, extra_minutes)";

interface StaffRecord {
  id: string;
  name: string;
  active: boolean;
  color: number | null;
  staff_services: { service_id: string; extra_minutes: number }[];
}

function toRow(record: StaffRecord): StaffRow {
  return {
    id: record.id,
    name: record.name,
    active: record.active,
    color: record.color,
    services: record.staff_services.map((s) => ({
      serviceId: s.service_id,
      extraMinutes: s.extra_minutes,
    })),
  };
}

/** Equipo del salón. La RLS limita el resultado a salones de la persona. */
export async function listStaff(session: PanelSession, salonId: string): Promise<StaffRow[]> {
  const { data } = await session.supabase
    .from("staff")
    .select(STAFF_COLUMNS)
    .eq("salon_id", salonId)
    .order("sort_order")
    .order("created_at");
  return (data ?? []).map(toRow);
}

export async function getStaff(
  session: PanelSession,
  salonId: string,
  staffId: string,
): Promise<StaffRow | null> {
  if (!uuidSchema.safeParse(staffId).success) return null;
  const { data } = await session.supabase
    .from("staff")
    .select(STAFF_COLUMNS)
    .eq("salon_id", salonId)
    .eq("id", staffId)
    .maybeSingle();
  return data ? toRow(data) : null;
}

/** Color de cada profesional activo en la agenda (el elegido o el que le toca por orden). */
export function staffColorMap(staff: StaffRow[]): Map<string, number> {
  return assignStaffColors(staff.filter((s) => s.active));
}

export function toStaffFormValues(staff: StaffRow, color: number): StaffFormValues {
  return {
    name: staff.name,
    active: staff.active,
    color: String(color),
    services: Object.fromEntries(staff.services.map((s) => [s.serviceId, String(s.extraMinutes)])),
  };
}
