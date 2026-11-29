import "server-only";
import type { PanelSession } from "../auth/guard";
import { uuidSchema } from "../salons/queries";
import type { StaffFormValues } from "./actions";

export interface StaffRow {
  id: string;
  name: string;
  active: boolean;
  services: { serviceId: string; extraMinutes: number }[];
}

const STAFF_COLUMNS = "id, name, active, staff_services(service_id, extra_minutes)";

interface StaffRecord {
  id: string;
  name: string;
  active: boolean;
  staff_services: { service_id: string; extra_minutes: number }[];
}

function toRow(record: StaffRecord): StaffRow {
  return {
    id: record.id,
    name: record.name,
    active: record.active,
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

export function toStaffFormValues(staff: StaffRow): StaffFormValues {
  return {
    name: staff.name,
    active: staff.active,
    services: Object.fromEntries(staff.services.map((s) => [s.serviceId, String(s.extraMinutes)])),
  };
}
