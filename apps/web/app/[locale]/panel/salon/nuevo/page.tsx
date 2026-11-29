import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { MFA_PATHS, ownerMfaRequirement } from "@/server/auth/mfa";
import { createSupabaseServerClient } from "@/server/supabase/server";
import { CreateSalonForm } from "./create-salon-form";

export default async function NewSalonPage() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const locale = await getLocale();
  if (!data?.claims) {
    redirect({ href: "/entrar", locale });
    return null;
  }

  const mfa = await ownerMfaRequirement(supabase, data.claims.sub);
  if (mfa !== "none") {
    redirect({ href: MFA_PATHS[mfa], locale });
    return null;
  }

  const t = await getTranslations("salon.create");
  return (
    <>
      <h1>{t("title")}</h1>
      <p>{t("intro")}</p>
      <CreateSalonForm locale={locale} />
    </>
  );
}
