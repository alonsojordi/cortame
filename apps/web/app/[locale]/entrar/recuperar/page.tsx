import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ResetRequestForm } from "@/components/auth/password-forms";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.password");
  return { title: t("resetTitle") };
}

/** Pedir un enlace para crear una contraseña nueva (ADR 0015). */
export default async function ResetPasswordPage() {
  const t = await getTranslations("auth.password");
  return (
    <div className="stack">
      <h1>{t("resetTitle")}</h1>
      <p>{t("resetIntro")}</p>
      <ResetRequestForm />
    </div>
  );
}
