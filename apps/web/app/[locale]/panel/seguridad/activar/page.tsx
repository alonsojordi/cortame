import { getLocale, getTranslations } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { MFA_PATHS, ownerMfaRequirement } from "@/server/auth/mfa";
import { demoRoleOf } from "@/server/demo/queries";
import { createSupabaseServerClient } from "@/server/supabase/server";
import { EnrollForm } from "./enroll-form";

export default async function EnrollMfaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const locale = await getLocale();
  if (!data?.claims) {
    redirect({ href: "/entrar", locale });
    return null;
  }
  // Con un factor ya verificado, lo que toca es verificar, no activar otro.
  const requirement = await ownerMfaRequirement(supabase, data.claims);
  if (requirement === "verify") {
    redirect({ href: MFA_PATHS.verify, locale });
    return null;
  }

  const t = await getTranslations("mfa.setup");
  const { creado } = await searchParams;

  // Cuenta demo compartida (ADR 0012): no se puede activar, dejaría fuera a los demás.
  if (await demoRoleOf(supabase)) {
    return (
      <>
        <h1>{t("title")}</h1>
        <p className="notice" role="note">
          {t("demoUnavailable")}
        </p>
        <p>
          <Link href="/panel">{t("demoBack")}</Link>
        </p>
      </>
    );
  }
  return (
    <>
      {creado === "1" ? (
        <p className="notice" role="status">
          {t("created")}
        </p>
      ) : null}
      <h1>{t("title")}</h1>
      <p>{t("intro")}</p>
      <EnrollForm />
      {requirement === "enroll" ? (
        // Su salón ya tiene citas y no es una versión de prueba: no se puede aplazar (ADR 0010).
        <p className="hint">{t("requiredHint")}</p>
      ) : (
        <>
          {/* La MFA se puede aplazar (ADR 0007): el panel lo recuerda hasta que se active. */}
          <p className="later">
            <Link className="button-secondary" href="/panel">
              {t("later")}
            </Link>
          </p>
          <p className="hint">{t("laterHint")}</p>
        </>
      )}
    </>
  );
}
