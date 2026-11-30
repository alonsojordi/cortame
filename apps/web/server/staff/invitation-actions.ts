"use server";

import { staffInviteSchema } from "@cortame/core";
import { renderStaffInviteEmail } from "@cortame/email/staff-invite";
import { DEFAULT_LOCALE, isLocale } from "@cortame/i18n/locales";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { redirect } from "@/i18n/navigation";
import { requirePanelSession } from "../auth/guard";
import { sendEmail } from "../email/send";
import { serverEnv } from "../env";
import { isTestModeFromProcess } from "../env/test-mode";
import { getSalonAccess, uuidSchema } from "../salons/queries";

export interface InviteFormState {
  status: "idle" | "invalidEmail";
  email?: string;
}

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

const staffPath = (salonId: string, staffId: string, notice: string) =>
  `/panel/salones/${salonId}/equipo/${staffId}?acceso=${notice}#acceso`;

const idsSchema = z.object({ salonId: uuidSchema, staffId: uuidSchema });

/**
 * El dueño invita a un profesional con su email (RF-06, ADR 0016). La RLS de
 * staff_invitations solo deja hacerlo al owner (con la MFA si la tiene). El correo sale en el
 * idioma del salón; si no sale, la invitación sigue valiendo: basta con entrar con ese email.
 * No se registra el email en ningún log (RNF-41).
 */
export async function inviteStaff(
  _prev: InviteFormState,
  formData: FormData,
): Promise<InviteFormState> {
  const session = await requirePanelSession();
  const locale = await getLocale();
  const email = text(formData, "email");
  const parsed = staffInviteSchema.safeParse({
    salonId: text(formData, "salonId"),
    staffId: text(formData, "staffId"),
    email,
  });
  if (!parsed.success) {
    const ids = idsSchema.safeParse({
      salonId: text(formData, "salonId"),
      staffId: text(formData, "staffId"),
    });
    if (!ids.success) return redirect({ href: "/panel", locale });
    return { status: "invalidEmail", email };
  }
  const { salonId, staffId } = parsed.data;
  const salon = await getSalonAccess(session, salonId);
  if (!salon || salon.role !== "owner") return redirect({ href: "/panel", locale });

  const { data: staff } = await session.supabase
    .from("staff")
    .select("name, user_id")
    .eq("id", staffId)
    .eq("salon_id", salonId)
    .maybeSingle();
  if (!staff || staff.user_id) {
    return redirect({ href: staffPath(salonId, staffId, "error"), locale });
  }

  // Invitar otra vez sustituye la invitación anterior (una por profesional).
  await session.supabase.from("staff_invitations").delete().eq("staff_id", staffId);
  const { data: invitation, error } = await session.supabase
    .from("staff_invitations")
    .insert({
      salon_id: salonId,
      staff_id: staffId,
      email: parsed.data.email,
      invited_by: session.userId,
    })
    .select("id")
    .single();
  if (error || !invitation) {
    const notice = error?.hint === "invite_limit" ? "limite" : "error";
    return redirect({ href: staffPath(salonId, staffId, notice), locale });
  }

  const mailLocale = isLocale(salon.defaultLocale) ? salon.defaultLocale : DEFAULT_LOCALE;
  let sent: "sent" | "skipped" | "failed" = "skipped";
  try {
    const loginUrl = new URL(
      mailLocale === DEFAULT_LOCALE ? "/entrar" : `/${mailLocale}/entrar`,
      serverEnv().SITE_URL,
    ).toString();
    const rendered = renderStaffInviteEmail(
      mailLocale,
      { salonName: salon.name, staffName: staff.name, email: parsed.data.email, loginUrl },
      { testMode: isTestModeFromProcess() },
    );
    sent = await sendEmail(
      { to: parsed.data.email, ...rendered },
      { idempotencyKey: `invitacion-${invitation.id}` },
    );
  } catch {
    sent = "failed";
  }
  // Solo el motivo: ni direcciones ni contenidos en los registros (RNF-41).
  if (sent === "failed") console.error("staff-invite-email: delivery_failed");
  return redirect({
    href: staffPath(salonId, staffId, sent === "sent" ? "invitado" : "sinCorreo"),
    locale,
  });
}

/** El dueño anula la invitación pendiente (RF-06). */
export async function cancelStaffInvitation(formData: FormData): Promise<void> {
  const session = await requirePanelSession();
  const locale = await getLocale();
  const ids = idsSchema.safeParse({
    salonId: text(formData, "salonId"),
    staffId: text(formData, "staffId"),
  });
  if (!ids.success) return redirect({ href: "/panel", locale });
  const { error } = await session.supabase
    .from("staff_invitations")
    .delete()
    .eq("staff_id", ids.data.staffId)
    .eq("salon_id", ids.data.salonId);
  return redirect({
    href: staffPath(ids.data.salonId, ids.data.staffId, error ? "error" : "anulada"),
    locale,
  });
}

/**
 * El dueño quita el acceso al momento (RF-06): public.revoke_staff_access borra la
 * membership de profesional y desenlaza la ficha. Las citas y la ficha se quedan.
 */
export async function revokeStaffAccess(formData: FormData): Promise<void> {
  const session = await requirePanelSession();
  const locale = await getLocale();
  const ids = idsSchema.safeParse({
    salonId: text(formData, "salonId"),
    staffId: text(formData, "staffId"),
  });
  if (!ids.success) return redirect({ href: "/panel", locale });
  const { error } = await session.supabase.rpc("revoke_staff_access", {
    p_salon_id: ids.data.salonId,
    p_staff_id: ids.data.staffId,
  });
  return redirect({
    href: staffPath(ids.data.salonId, ids.data.staffId, error ? "error" : "quitado"),
    locale,
  });
}

/** La persona invitada acepta desde su panel (RF-06). Postgres comprueba su email verificado. */
export async function acceptStaffInvitation(formData: FormData): Promise<void> {
  const session = await requirePanelSession();
  const locale = await getLocale();
  const id = uuidSchema.safeParse(text(formData, "invitationId"));
  if (!id.success) return redirect({ href: "/panel?invitacion=error", locale });
  const { data: salonId, error } = await session.supabase.rpc("accept_staff_invitation", {
    p_invitation_id: id.data,
  });
  if (error || !salonId) return redirect({ href: "/panel?invitacion=error", locale });
  return redirect({ href: `/panel?invitacion=aceptada`, locale });
}
