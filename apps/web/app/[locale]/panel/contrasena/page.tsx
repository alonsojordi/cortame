import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ChangePasswordForm } from "@/components/auth/password-forms";
import { requirePanelSession } from "@/server/auth/guard";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.password");
  return { title: t("changeTitle") };
}

/**
 * Elegir o cambiar la contraseña (ADR 0014). Llega aquí el enlace de "He olvidado la
 * contraseña". Exige sesión y, al owner con MFA, haberla verificado (RNF-01).
 */
export default async function ChangePasswordPage() {
  await requirePanelSession();
  const t = await getTranslations("auth.password");
  return (
    <div className="stack">
      <h1>{t("changeTitle")}</h1>
      <p>{t("changeIntro")}</p>
      <ChangePasswordForm />
    </div>
  );
}
