import "server-only";
import type { PanelSession } from "../auth/guard";

export interface StaffAccess {
  /** Entra con su propia cuenta (staff.user_id enlazado). */
  linked: boolean;
  /** Email de la invitación pendiente, si la hay. Solo lo ve el owner (RLS). */
  pendingEmail: string | null;
}

/** Acceso a Cortame de un profesional (RF-06). La RLS limita todo al salón de la persona. */
export async function getStaffAccess(
  session: PanelSession,
  salonId: string,
  staffId: string,
): Promise<StaffAccess> {
  const [staff, invitation] = await Promise.all([
    session.supabase
      .from("staff")
      .select("user_id")
      .eq("id", staffId)
      .eq("salon_id", salonId)
      .maybeSingle(),
    session.supabase
      .from("staff_invitations")
      .select("email, expires_at")
      .eq("staff_id", staffId)
      .eq("salon_id", salonId)
      .maybeSingle(),
  ]);
  const pending =
    invitation.data && new Date(invitation.data.expires_at).getTime() > Date.now()
      ? invitation.data.email
      : null;
  return { linked: Boolean(staff.data?.user_id), pendingEmail: pending };
}

export interface MyInvitation {
  id: string;
  salonName: string;
  staffName: string;
}

/** Invitaciones pendientes para el email verificado de la sesión (RF-06). */
export async function listMyInvitations(session: PanelSession): Promise<MyInvitation[]> {
  const { data } = await session.supabase.rpc("my_staff_invitations");
  return (data ?? []).map((row) => ({
    id: row.id,
    salonName: row.salon_name,
    staffName: row.staff_name,
  }));
}
