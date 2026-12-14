import { assignStaffColors } from "@cortame/core";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { requirePanelSession } from "@/server/auth/guard";
import { getSalonAccess } from "@/server/salons/queries";
import { listServices } from "@/server/services/queries";
import { listStaff } from "@/server/staff/queries";
import { StaffForm } from "../staff-form";
import type { Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pageTitles");
  return { title: t("staffNew") };
}

export default async function NewStaffPage({ params }: { params: Promise<{ salonId: string }> }) {
  const session = await requirePanelSession();
  const { salonId } = await params;
  const salon = await getSalonAccess(session, salonId);
  // Solo el propietario gestiona el equipo (la RLS lo exige igualmente).
  if (!salon || salon.role !== "owner") notFound();
  const [t, services, team] = await Promise.all([
    getTranslations("staffForm"),
    listServices(session, salon.id),
    listStaff(session, salon.id),
  ]);
  // El primer color de la paleta que no usa nadie.
  const color =
    assignStaffColors([...team.filter((s) => s.active), { id: "nuevo", color: null }]).get(
      "nuevo",
    ) ?? 0;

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
          color: String(color),
          services: Object.fromEntries(services.map((s) => [s.id, "0"])),
        }}
      />
    </>
  );
}
