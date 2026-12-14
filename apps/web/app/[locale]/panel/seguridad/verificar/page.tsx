import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { MFA_PATHS, ownerMfaRequirement } from "@/server/auth/mfa";
import { createSupabaseServerClient } from "@/server/supabase/server";
import { VerifyForm } from "./verify-form";
import type { Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pageTitles");
  return { title: t("mfaVerify") };
}

export default async function VerifyMfaPage() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const locale = await getLocale();
  if (!data?.claims) {
    redirect({ href: "/entrar", locale });
    return null;
  }
  const requirement = await ownerMfaRequirement(supabase, data.claims);
  if (requirement !== "verify") {
    redirect({
      href: requirement === "suggest" || requirement === "enroll" ? MFA_PATHS.enroll : "/panel",
      locale,
    });
    return null;
  }

  const t = await getTranslations("mfa.verify");
  return (
    <>
      <h1>{t("title")}</h1>
      <p>{t("intro")}</p>
      <VerifyForm />
    </>
  );
}
