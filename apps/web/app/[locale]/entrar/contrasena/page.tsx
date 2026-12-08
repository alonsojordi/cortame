import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PasswordSignInForm } from "@/components/auth/password-forms";
import { Link } from "@/i18n/navigation";
import { isTestModeFromProcess } from "@/server/env/test-mode";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.password");
  return { title: t("signInTitle") };
}

/** Entrar con email y contraseña (ADR 0015). */
export default async function PasswordSignInPage() {
  const t = await getTranslations("auth.password");
  return (
    <div className="stack">
      <h1>{t("signInTitle")}</h1>
      <PasswordSignInForm />
      {isTestModeFromProcess() ? (
        // Web de prueba (ADR 0017): la cuenta de prueba, para entrar sin crear nada.
        <p className="notice" role="note">
          {t("testHint")}
        </p>
      ) : null}
      <ul className="link-list">
        <li>
          <Link className="link-block" href="/entrar/recuperar">
            {t("forgot")}
          </Link>
        </li>
        <li>
          <Link className="link-block" href="/entrar/crear-cuenta">
            {t("noAccount")}
          </Link>
        </li>
        <li>
          <Link className="link-block" href="/entrar">
            {t("withLink")}
          </Link>
        </li>
      </ul>
    </div>
  );
}
