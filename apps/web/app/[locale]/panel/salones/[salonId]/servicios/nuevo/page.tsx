import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { requirePanelSession } from "@/server/auth/guard";
import { getSalonAccess } from "@/server/salons/queries";
import { ServiceForm } from "../service-form";
import type { Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pageTitles");
  return { title: t("serviceNew") };
}

export default async function NewServicePage({ params }: { params: Promise<{ salonId: string }> }) {
  const session = await requirePanelSession();
  const { salonId } = await params;
  const salon = await getSalonAccess(session, salonId);
  // Solo el propietario gestiona servicios (la RLS lo exige igualmente).
  if (!salon || salon.role !== "owner") notFound();
  const t = await getTranslations("serviceForm");

  return (
    <>
      <h1>{t("titleNew")}</h1>
      <ServiceForm salonId={salon.id} />
    </>
  );
}
