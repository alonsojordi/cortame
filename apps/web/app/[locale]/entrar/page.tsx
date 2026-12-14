import { getTranslations } from "next-intl/server";
import { AccountPrivacyNotice } from "@/components/legal/account-privacy-notice";
import { Link } from "@/i18n/navigation";
import { LoginForm } from "./login-form";
import type { Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pageTitles");
  return { title: t("signIn") };
}

/**
 * Entrar (ADR 0013, ADR 0015). Solo para la peluquería (dueño y profesionales): enlace por
 * email o contraseña. El cliente no necesita cuenta y llega al buscador desde la portada.
 * La administración no aparece: entra con su cuenta y va a /admin (ADR 0006).
 */
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const t = await getTranslations("auth.login");
  const { error } = await searchParams;

  return (
    <>
      <h1>{t("title")}</h1>
      {error === "enlace" ? (
        <p className="error" role="alert">
          {t("linkInvalid")}
        </p>
      ) : null}
      <section className="stack">
        <p>
          {t("salonBody")} {t("intro")}
        </p>
        <LoginForm />
        <ul className="link-list">
          <li>
            <Link className="link-block" href="/entrar/contrasena">
              {t("withPassword")}
            </Link>
          </li>
          <li>
            <Link className="link-block" href="/entrar/crear-cuenta">
              {t("createAccount")}
            </Link>
          </li>
        </ul>
        <AccountPrivacyNotice />
      </section>
    </>
  );
}
