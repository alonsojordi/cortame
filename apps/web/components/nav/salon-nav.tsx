import { getTranslations } from "next-intl/server";
import { NavLink } from "./nav-link";

/**
 * Menú de las secciones de un salón. En escritorio es una columna lateral y en el móvil una
 * fila que se desliza con el dedo (globals.css, .salon-nav). Mismo orden en los dos.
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
    { href: base, label: tNav("overview"), exact: true },
    { href: `${base}/agenda`, label: t("agenda") },
    { href: `${base}/citas`, label: t("appointments") },
    { href: `${base}/clientes`, label: tClients("title") },
    ...(isOwner ? [{ href: `${base}/informes`, label: tReports("link") }] : []),
    { href: `${base}/servicios`, label: t("services") },
    { href: `${base}/equipo`, label: t("team") },
    { href: `${base}/horario`, label: t("hours") },
    { href: `${base}/compartir`, label: tShare("title") },
    ...(isOwner ? [{ href: `${base}/datos`, label: tData("link") }] : []),
  ];

  return (
    <nav className="salon-nav" aria-label={tNav("sections")}>
      <p className="salon-nav-name">{salonName}</p>
      <ul>
        {sections.map((section) => (
          <li key={section.href}>
            <NavLink href={section.href} exact={section.exact}>
              {section.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
