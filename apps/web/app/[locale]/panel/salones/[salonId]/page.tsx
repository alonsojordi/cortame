import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { requirePanelSession } from "@/server/auth/guard";
import { getSalonAccess } from "@/server/salons/queries";

export default async function SalonHomePage({ params }: { params: Promise<{ salonId: string }> }) {
  const session = await requirePanelSession();
  const { salonId } = await params;
  // Sin membership, 404: no se revela si el salón existe.
  const salon = await getSalonAccess(session, salonId);
  if (!salon) notFound();
  const t = await getTranslations("salonHome");

  return (
    <>
      <h1>{salon.name}</h1>
      <ul className="link-list">
        <li>
          <Link href={`/panel/salones/${salon.id}/agenda`}>{t("agenda")}</Link>
        </li>
        <li>
          <Link href={`/panel/salones/${salon.id}/citas`}>{t("appointments")}</Link>
        </li>
        <li>
          <Link href={`/panel/salones/${salon.id}/servicios`}>{t("services")}</Link>
        </li>
        <li>
          <Link href={`/panel/salones/${salon.id}/equipo`}>{t("team")}</Link>
        </li>
        <li>
          <Link href={`/panel/salones/${salon.id}/horario`}>{t("hours")}</Link>
        </li>
      </ul>
      <p>
        <Link href="/panel">{t("back")}</Link>
      </p>
    </>
  );
}
