import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SignUpForm } from "@/components/auth/password-forms";
import { AccountPrivacyNotice } from "@/components/legal/account-privacy-notice";
import { Link } from "@/i18n/navigation";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.password");
  return { title: t("signUpTitle") };
}

/** Crear una cuenta de peluquería con contraseña (ADR 0015). */
export default async function SignUpPage() {
  const t = await getTranslations("auth.password");
  return (
    <div className="stack">
      <h1>{t("signUpTitle")}</h1>
      <p>{t("signUpIntro")}</p>
      <SignUpForm />
      <AccountPrivacyNotice />
      <ul className="link-list">
        <li>
          <Link className="link-block" href="/entrar/contrasena">
            {t("haveAccount")}
          </Link>
        </li>
      </ul>
    </div>
  );
}
