import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { requirePanelSession } from "@/server/auth/guard";
import { getSalonAccess } from "@/server/salons/queries";
import { listServices } from "@/server/services/queries";
import { SubmitButton } from "@/components/submit-button";
import { StaffInviteForm } from "@/components/staff-invite-form";
import { cancelStaffInvitation, revokeStaffAccess } from "@/server/staff/invitation-actions";
import { getStaffAccess } from "@/server/staff/invitations";
import { getStaff, listStaff, staffColorMap, toStaffFormValues } from "@/server/staff/queries";
import { StaffForm } from "../staff-form";
import type { Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pageTitles");
  return { title: t("staffEdit") };
}

const NOTICES = ["invitado", "sinCorreo", "anulada", "quitado", "limite", "error"] as const;

export default async function EditStaffPage({
  params,
  searchParams,
}: {
  params: Promise<{ salonId: string; staffId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requirePanelSession();
  const { salonId, staffId } = await params;
  const salon = await getSalonAccess(session, salonId);
  if (!salon || salon.role !== "owner") notFound();
  const [staff, team, services, t, tAccess, query] = await Promise.all([
    getStaff(session, salon.id, staffId),
    listStaff(session, salon.id),
    listServices(session, salon.id),
    getTranslations("staffForm"),
    getTranslations("staffAccess"),
    searchParams,
  ]);
  if (!staff) notFound();
  const access = await getStaffAccess(session, salon.id, staff.id);
  const notice = NOTICES.find((n) => n === query.acceso);

  return (
    <>
      <h1>{t("titleEdit")}</h1>
      <StaffForm
        salonId={salon.id}
        staffId={staff.id}
        services={services.map((s) => ({ id: s.id, name: s.name }))}
        initial={toStaffFormValues(staff, staffColorMap(team).get(staff.id) ?? staff.color ?? 0)}
      />
      {/* RF-06, ADR 0016: el profesional entra con su propia cuenta y ve su agenda. */}
      <section id="acceso" className="stack" aria-labelledby="acceso-title">
        <h2 id="acceso-title">{tAccess("title")}</h2>
        {notice ? (
          <p
            className={notice === "error" || notice === "limite" ? "notice error" : "notice"}
            role={notice === "error" || notice === "limite" ? "alert" : "status"}
          >
            {tAccess(`notices.${notice}`)}
          </p>
        ) : null}
        {access.linked ? (
          <form action={revokeStaffAccess} className="stack">
            <p>{tAccess("linked")}</p>
            <input type="hidden" name="salonId" value={salon.id} />
            <input type="hidden" name="staffId" value={staff.id} />
            <SubmitButton
              label={tAccess("revoke")}
              pendingLabel={tAccess("working")}
              className="button-secondary"
            />
          </form>
        ) : access.pendingEmail ? (
          <form action={cancelStaffInvitation} className="stack">
            <p>{tAccess("pending", { email: access.pendingEmail })}</p>
            <input type="hidden" name="salonId" value={salon.id} />
            <input type="hidden" name="staffId" value={staff.id} />
            <SubmitButton
              label={tAccess("cancel")}
              pendingLabel={tAccess("working")}
              className="button-secondary"
            />
          </form>
        ) : (
          <>
            <p>{tAccess("none")}</p>
            <StaffInviteForm salonId={salon.id} staffId={staff.id} />
          </>
        )}
      </section>
    </>
  );
}
