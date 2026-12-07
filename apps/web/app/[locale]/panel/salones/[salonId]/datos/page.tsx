import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { InfoTip } from "@/components/info-tip";
import { Link } from "@/i18n/navigation";
import { requirePanelSession } from "@/server/auth/guard";
import { AUDIT_LIMIT, getAuditEntries } from "@/server/export/audit";
import { getSalonAccess } from "@/server/salons/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("dataPage");
  return { title: t("metaTitle") };
}

/**
 * Tus datos (RF-62, RF-64): descargar todo el salón y ver el registro de actividad. Solo el
 * propietario; el resto del equipo ve un aviso. La descarga la sirve /api/exportar, que vuelve a
 * comprobar el permiso y apunta la descarga en el registro.
 */
export default async function DataPage({ params }: { params: Promise<{ salonId: string }> }) {
  const session = await requirePanelSession();
  const { salonId } = await params;
  const salon = await getSalonAccess(session, salonId);
  if (!salon) notFound();
  const [t, tCommon, format] = await Promise.all([
    getTranslations("dataPage"),
    getTranslations("common"),
    getFormatter(),
  ]);
  const base = `/panel/salones/${salon.id}`;

  const header = (
    <>
      <p className="breadcrumb">
        <Link href={base}>{salon.name}</Link>
      </p>
      <h1>{t("title")}</h1>
    </>
  );
  if (salon.role !== "owner") {
    return (
      <>
        {header}
        <p className="notice" role="note">
          {t("ownerOnly")}
        </p>
      </>
    );
  }

  const entries = await getAuditEntries(session, salon.id);
  return (
    <>
      {header}

      <section className="stack" aria-labelledby="data-export">
        <InfoTip label={tCommon("moreInfo")} text={t("exportHint")}>
          <h2 id="data-export">{t("exportTitle")}</h2>
        </InfoTip>
        <p>
          <a className="button-primary" href={`/api/exportar/${salon.id}`} download>
            {t("exportButton")}
          </a>
        </p>
      </section>

      <section className="stack" aria-labelledby="data-import">
        <InfoTip label={tCommon("moreInfo")} text={t("importHint")}>
          <h2 id="data-import">{t("importTitle")}</h2>
        </InfoTip>
        <p>
          <Link className="button-secondary" href={`${base}/datos/importar`}>
            {t("importButton")}
          </Link>
        </p>
      </section>

      <section className="stack" aria-labelledby="data-deletion">
        <InfoTip label={tCommon("moreInfo")} text={t("deletionHint")}>
          <h2 id="data-deletion">{t("deletionTitle")}</h2>
        </InfoTip>
        <p>
          <Link className="button-secondary" href={`${base}/datos/baja`}>
            {t("deletionButton")}
          </Link>
        </p>
      </section>

      <section className="stack" aria-labelledby="data-audit">
        <InfoTip label={tCommon("moreInfo")} text={t("auditHint")}>
          <h2 id="data-audit">{t("auditTitle")}</h2>
        </InfoTip>
        {entries.length === 0 ? (
          <p>{t("auditEmpty")}</p>
        ) : (
          <>
            <div
              className="table-scroll"
              tabIndex={0}
              role="region"
              aria-labelledby="audit-caption"
            >
              <table>
                <caption id="audit-caption" className="visually-hidden">
                  {t("auditTitle")}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">{t("colWhen")}</th>
                    <th scope="col">{t("colWho")}</th>
                    <th scope="col">{t("colWhat")}</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((entry) => (
                    <tr key={entry.id}>
                      <td>
                        {format.dateTime(new Date(entry.at), {
                          dateStyle: "medium",
                          timeStyle: "short",
                          timeZone: salon.timeZone,
                        })}
                      </td>
                      <td>
                        {entry.who.kind === "name"
                          ? entry.who.name
                          : entry.who.kind === "role"
                            ? t(`who.${entry.who.role}`)
                            : t(`who.${entry.who.kind}`)}
                      </td>
                      <td>{t(`actions.${entry.action}`)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {entries.length >= AUDIT_LIMIT ? (
              <p className="hint">{t("auditShown", { count: AUDIT_LIMIT })}</p>
            ) : null}
          </>
        )}
      </section>
    </>
  );
}
