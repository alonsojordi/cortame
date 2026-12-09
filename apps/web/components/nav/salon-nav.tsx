import { getTranslations } from "next-intl/server";
import { SalonMenu } from "./salon-menu";

/**
 * Secciones de un salón (el menú está en salon-menu.tsx). Mismo orden en móvil y escritorio.
 */
export async function SalonNav({
  salonId,
  salonName,
  isOwner,
}: {
  salonId: string;
  salonName: string;
  isOwner: boolean;
}) {
  const [t, tNav, tShare, tClients, tData, tReports] = await Promise.all([
    getTranslations("salonHome"),
    getTranslations("nav"),
    getTranslations("share"),
    getTranslations("clients"),
    getTranslations("dataPage"),
    getTranslations("reports"),
  ]);
  const base = `/panel/salones/${salonId}`;
  const sections = [
    { href: base, label: tNav("overview"), exact: true, icon: "home" as const },
    { href: `${base}/agenda`, label: t("agenda"), icon: "agenda" as const },
    { href: `${base}/citas`, label: t("appointments"), icon: "appointments" as const },
    { href: `${base}/clientes`, label: tClients("title"), icon: "clients" as const },
    ...(isOwner
      ? [{ href: `${base}/informes`, label: tReports("link"), sheetIcon: "reports" as const }]
      : []),
    { href: `${base}/servicios`, label: t("services"), sheetIcon: "services" as const },
    { href: `${base}/equipo`, label: t("team"), sheetIcon: "team" as const },
    { href: `${base}/horario`, label: t("hours"), sheetIcon: "hours" as const },
    { href: `${base}/compartir`, label: tShare("title"), sheetIcon: "share" as const },
    ...(isOwner
      ? [{ href: `${base}/datos`, label: tData("link"), sheetIcon: "data" as const }]
      : []),
  ];

  return (
    <SalonMenu
      name={salonName}
      navLabel={tNav("sections")}
      menuLabel={tNav("menu")}
      moreLabel={tNav("more")}
      closeLabel={tNav("close")}
      sections={sections}
    />
  );
}
