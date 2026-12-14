import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { requirePanelSession } from "@/server/auth/guard";
import { getSalonAccess } from "@/server/salons/queries";
import { getService, toFormValues } from "@/server/services/queries";
import { ServiceForm } from "../service-form";
import type { Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pageTitles");
  return { title: t("serviceEdit") };
}

export default async function EditServicePage({
  params,
}: {
  params: Promise<{ salonId: string; serviceId: string }>;
}) {
  const session = await requirePanelSession();
  const { salonId, serviceId } = await params;
  const salon = await getSalonAccess(session, salonId);
  if (!salon || salon.role !== "owner") notFound();
  const service = await getService(session, salon.id, serviceId);
  if (!service) notFound();
  const t = await getTranslations("serviceForm");

  return (
    <>
      <h1>{t("titleEdit")}</h1>
      <ServiceForm salonId={salon.id} serviceId={service.id} initial={toFormValues(service)} />
      <p className="danger-zone">
        <Link
          className="button-secondary button-danger"
          href={`/panel/salones/${salon.id}/servicios/${service.id}/eliminar`}
        >
          {t("deleteLink")}
        </Link>
      </p>
    </>
  );
}
