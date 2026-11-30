import { getFormatter, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requirePlatformAdmin } from "@/server/admin/guard";
import { getAdminOverview } from "@/server/admin/queries";
import { getDemoStatus } from "@/server/demo/queries";
import { isTestModeFromProcess } from "@/server/env/test-mode";
import { createSupabaseServerClient } from "@/server/supabase/server";

/**
 * Modo prueba de la base de datos (ADR 0010), con la sesión del administrador. Si la
 * consulta falla, se muestra apagado, como lo trata la regla de la MFA (fallo seguro).
 */
async function databaseTestMode(): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("is_test_mode");
  return !error && data === true;
}

export default async function AdminPage() {
  // Sesión, correo de administración y MFA (ADR 0006). Si no, 404 o a la MFA.
  const { demo } = await requirePlatformAdmin();
  const [t, format, overview, dbTestMode, demoStatus] = await Promise.all([
    getTranslations("admin"),
    getFormatter(),
    getAdminOverview({ demo }),
    databaseTestMode(),
    getDemoStatus(),
  ]);
  const webTestMode = isTestModeFromProcess();
  const state = (on: boolean) => (on ? t("testMode.on") : t("testMode.off"));

  return (
    <>
      <h1>{t("title")}</h1>
      {demo ? (
        // Administrador demo (ADR 0012): solo ve los salones demo.
        <p className="notice" role="note">
          {t("demoNotice")}
        </p>
      ) : null}
      <p>{t("intro")}</p>

      {/* Solo para consultar: se cambia en Vercel y en el workflow de Supabase (ADR 0010). */}
      <section aria-labelledby="test-mode-title">
        <h2 id="test-mode-title">{t("testMode.title")}</h2>
        <dl className="stats">
          <div>
            <dt>{t("testMode.web")}</dt>
            <dd>{state(webTestMode)}</dd>
          </div>
          <div>
            <dt>{t("testMode.database")}</dt>
            <dd>{state(dbTestMode)}</dd>
          </div>
          <div>
            <dt>{t("testMode.demo")}</dt>
            <dd>{t(`testMode.demoStatus.${demoStatus}`)}</dd>
          </div>
        </dl>
        {dbTestMode !== webTestMode ? (
          <p className="notice" role="note">
            {t("testMode.mismatch")}
          </p>
        ) : null}
        <p className="hint">{t("testMode.hint")}</p>
      </section>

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
            {overview.accounts === null ? null : (
              <div>
                <dt>{t("accounts")}</dt>
                <dd className="numeric">{format.number(overview.accounts)}</dd>
              </div>
            )}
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
