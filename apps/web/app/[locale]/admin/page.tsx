import { getFormatter, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requirePlatformAdmin } from "@/server/admin/guard";
import { getAdminOverview } from "@/server/admin/queries";

export default async function AdminPage() {
  // Sesión, correo de administración y MFA (ADR 0006). Si no, 404 o a la MFA.
  await requirePlatformAdmin();
  const [t, format, overview] = await Promise.all([
    getTranslations("admin"),
    getFormatter(),
    getAdminOverview(),
  ]);

  return (
    <>
      <h1>{t("title")}</h1>
      <p>{t("intro")}</p>

      {overview === null ? (
        <p className="error" role="alert">
          {t("notConfigured")}
        </p>
      ) : (
        <>
          <dl className="stats">
            <div>
              <dt>{t("salons")}</dt>
              <dd className="numeric">{format.number(overview.salons.length)}</dd>
            </div>
            <div>
              <dt>{t("accounts")}</dt>
              <dd className="numeric">{format.number(overview.accounts)}</dd>
            </div>
          </dl>

          {overview.salons.length === 0 ? (
            <p>{t("empty")}</p>
          ) : (
            <div
              className="table-scroll"
              tabIndex={0}
              role="region"
              aria-labelledby="salons-caption"
            >
              <table>
                <caption id="salons-caption">{t("tableCaption")}</caption>
                <thead>
                  <tr>
                    <th scope="col">{t("colName")}</th>
                    <th scope="col">{t("colSlug")}</th>
                    <th scope="col">{t("colCreated")}</th>
                    <th scope="col">{t("colMembers")}</th>
                    <th scope="col">{t("colStaff")}</th>
                    <th scope="col">{t("colServices")}</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.salons.map((salon) => (
                    <tr key={salon.id}>
                      <th scope="row">{salon.name}</th>
                      <td dir="ltr">{salon.slug}</td>
                      <td>
                        {format.dateTime(new Date(salon.createdAt), {
                          dateStyle: "medium",
                          timeZone: "Europe/Madrid",
                        })}
                      </td>
                      <td className="numeric">{salon.members}</td>
                      <td className="numeric">{salon.staff}</td>
                      <td className="numeric">{salon.services}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      <p>
        <Link href="/panel">{t("back")}</Link>
      </p>
    </>
  );
}
