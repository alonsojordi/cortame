import { getFormatter, getTranslations } from "next-intl/server";
import { AdminSettingsForm } from "@/components/admin-settings-form";
import { InfoTip } from "@/components/info-tip";
import { Link } from "@/i18n/navigation";
import { savePlatformSettings } from "@/server/admin/actions";
import { getPlatformSettings } from "@/server/admin/settings";
import { requirePlatformAdmin } from "@/server/admin/guard";
import { getAdminOverview } from "@/server/admin/queries";
import { isTestModeFromProcess } from "@/server/env/test-mode";
import { createSupabaseServerClient } from "@/server/supabase/server";
import type { Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pageTitles");
  return { title: t("admin") };
}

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
  await requirePlatformAdmin();
  const [t, tCommon, format, overview, dbTestMode, settings] = await Promise.all([
    getTranslations("admin"),
    getTranslations("common"),
    getFormatter(),
    getAdminOverview(),
    databaseTestMode(),
    getPlatformSettings(),
  ]);
  const webTestMode = isTestModeFromProcess();
  const state = (on: boolean) => (on ? t("testMode.on") : t("testMode.off"));

  return (
    <>
      <h1>{t("title")}</h1>

      {/* Solo para consultar: se cambia en Vercel y en el workflow de Supabase (ADR 0010). */}
      <section aria-labelledby="test-mode-title">
        <InfoTip label={tCommon("moreInfo")} text={t("testMode.hint")}>
          <h2 id="test-mode-title">{t("testMode.title")}</h2>
        </InfoTip>
        <dl className="stats">
          <div>
            <dt>{t("testMode.web")}</dt>
            <dd>{state(webTestMode)}</dd>
          </div>
          <div>
            <dt>{t("testMode.database")}</dt>
            <dd>{state(dbTestMode)}</dd>
          </div>
        </dl>
        {dbTestMode !== webTestMode ? (
          <p className="notice" role="note">
            {t("testMode.mismatch")}
          </p>
        ) : null}
      </section>

      <section aria-labelledby="settings-title">
        <h2 id="settings-title">{t("settings.title")}</h2>
        <p>{t("settings.intro")}</p>
        <AdminSettingsForm
          action={savePlatformSettings}
          whatsappReminders={settings.whatsappReminders}
        />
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
        <Link className="link-block" href="/panel">
          {t("back")}
        </Link>
      </p>
    </>
  );
}
