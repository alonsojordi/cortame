import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { requirePanelSession } from "@/server/auth/guard";
import { getSalonAccess } from "@/server/salons/queries";
import { listServices } from "@/server/services/queries";
import { StaffForm } from "../staff-form";

export default async function NewStaffPage({ params }: { params: Promise<{ salonId: string }> }) {
  const session = await requirePanelSession();
  const { salonId } = await params;
  const salon = await getSalonAccess(session, salonId);
  // Solo el propietario gestiona el equipo (la RLS lo exige igualmente).
  if (!salon || salon.role !== "owner") notFound();
  const [t, services] = await Promise.all([
    getTranslations("staffForm"),
    listServices(session, salon.id),
  ]);

  return (
    <>
      <h1>{t("titleNew")}</h1>
      <StaffForm
        salonId={salon.id}
        services={services.map((s) => ({ id: s.id, name: s.name }))}
        // Por defecto hace todos los servicios: lo habitual en un salón pequeño.
        initial={{
          name: "",
          active: true,
          services: Object.fromEntries(services.map((s) => [s.id, "0"])),
        }}
      />
    </>
  );
}
