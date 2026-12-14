import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { requirePanelSession } from "@/server/auth/guard";
import { getSalonAccess } from "@/server/salons/queries";
import { listStaff, staffColorMap } from "@/server/staff/queries";
import type { Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pageTitles");
  return { title: t("team") };
}

export default async function TeamPage({
  params,
  searchParams,
}: {
  params: Promise<{ salonId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requirePanelSession();
  const { salonId } = await params;
  const salon = await getSalonAccess(session, salonId);
  if (!salon) notFound();

  const [t, staff, query] = await Promise.all([
    getTranslations("staff"),
    listStaff(session, salon.id),
    searchParams,
  ]);
  const isOwner = salon.role === "owner";
  const colors = staffColorMap(staff);

  return (
    <>
      {query.guardado === "1" ? (
        <p className="notice" role="status">
          {t("saved")}
        </p>
      ) : null}
      <p className="breadcrumb">
        <Link href={`/panel/salones/${salon.id}`}>{salon.name}</Link>
      </p>
      <h1>{t("title")}</h1>

      {isOwner ? (
        <p>
          <Link className="button-primary" href={`/panel/salones/${salon.id}/equipo/nuevo`}>
            {t("new")}
          </Link>
        </p>
      ) : (
        <p>{t("readOnly")}</p>
      )}

      {staff.length === 0 ? (
        <p>{t("empty")}</p>
      ) : (
        <ul className="service-list">
          {staff.map((person) => (
            <li key={person.id}>
              <p
                className={`service-name${colors.has(person.id) ? ` prof-${colors.get(person.id)}` : ""}`}
              >
                {colors.has(person.id) ? <span className="staff-dot" aria-hidden="true" /> : null}
                {isOwner ? (
                  <Link
                    href={`/panel/salones/${salon.id}/equipo/${person.id}`}
                    aria-label={t("edit", { name: person.name })}
                  >
                    {person.name}
                  </Link>
                ) : (
                  person.name
                )}
              </p>
              <p className="service-meta">
                <span>{t("servicesCount", { count: person.services.length })}</span>
                {!person.active ? <span>{t("inactive")}</span> : null}
              </p>
              <p className="service-meta">
                <Link
                  href={`/panel/salones/${salon.id}/equipo/${person.id}/horario`}
                  aria-label={t("hoursLinkFor", { name: person.name })}
                >
                  {t("hoursLink")}
                </Link>
              </p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
