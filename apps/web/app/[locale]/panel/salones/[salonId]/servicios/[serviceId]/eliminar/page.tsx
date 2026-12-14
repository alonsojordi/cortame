import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { requirePanelSession } from "@/server/auth/guard";
import { getSalonAccess } from "@/server/salons/queries";
import { deactivateService, deleteService } from "@/server/services/actions";
import { countUpcomingAppointments, getService } from "@/server/services/queries";
import type { Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pageTitles");
  return { title: t("serviceDelete") };
}

export default async function DeleteServicePage({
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
  const [t, upcoming] = await Promise.all([
    getTranslations("serviceDelete"),
    countUpcomingAppointments(session, salon.id, service.id),
  ]);
  const back = `/panel/salones/${salon.id}/servicios/${service.id}`;

  if (upcoming > 0) {
    return (
      <>
        <h1>{t("titleBlocked", { name: service.name })}</h1>
        <p>{t("bodyBlocked", { count: upcoming })}</p>
        <form action={deactivateService} className="stack">
          <input type="hidden" name="salonId" value={salon.id} />
          <input type="hidden" name="serviceId" value={service.id} />
          <p>
            <button className="button-primary" type="submit">
              {t("deactivate")}
            </button>{" "}
            <Link href={back}>{t("cancel")}</Link>
          </p>
        </form>
      </>
    );
  }

  return (
    <>
      <h1>{t("title", { name: service.name })}</h1>
      <p>{t("bodyFree", { name: service.name })}</p>
      <form action={deleteService} className="stack">
        <input type="hidden" name="salonId" value={salon.id} />
        <input type="hidden" name="serviceId" value={service.id} />
        <p>
          <button className="button-secondary button-danger" type="submit">
            {t("confirm")}
          </button>{" "}
          <Link href={back}>{t("cancel")}</Link>
        </p>
      </form>
    </>
  );
}
