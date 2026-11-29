import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { requirePanelSession } from "@/server/auth/guard";
import { getSalonAccess } from "@/server/salons/queries";
import { listServices } from "@/server/services/queries";
import { getStaff, toStaffFormValues } from "@/server/staff/queries";
import { StaffForm } from "../staff-form";

export default async function EditStaffPage({
  params,
}: {
  params: Promise<{ salonId: string; staffId: string }>;
}) {
  const session = await requirePanelSession();
  const { salonId, staffId } = await params;
  const salon = await getSalonAccess(session, salonId);
  if (!salon || salon.role !== "owner") notFound();
  const [staff, services, t] = await Promise.all([
    getStaff(session, salon.id, staffId),
    listServices(session, salon.id),
    getTranslations("staffForm"),
  ]);
  if (!staff) notFound();

  return (
    <>
      <h1>{t("titleEdit")}</h1>
      <StaffForm
        salonId={salon.id}
        staffId={staff.id}
        services={services.map((s) => ({ id: s.id, name: s.name }))}
        initial={toStaffFormValues(staff)}
      />
    </>
  );
}
