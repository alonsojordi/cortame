import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { requirePanelSession } from "@/server/auth/guard";
import { getSalonAccess } from "@/server/salons/queries";
import { deleteService } from "@/server/services/actions";
import { getService } from "@/server/services/queries";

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
  const t = await getTranslations("serviceDelete");

  return (
    <>
      <h1>{t("title", { name: service.name })}</h1>
      <p>{t("body")}</p>
      <form action={deleteService} className="stack">
        <input type="hidden" name="salonId" value={salon.id} />
        <input type="hidden" name="serviceId" value={service.id} />
        <p>
          <button className="button-secondary button-danger" type="submit">
            {t("confirm")}
          </button>{" "}
          <Link href={`/panel/salones/${salon.id}/servicios`}>{t("cancel")}</Link>
        </p>
      </form>
    </>
  );
}
