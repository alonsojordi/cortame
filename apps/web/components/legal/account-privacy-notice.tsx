import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";

/**
 * Primera capa de la información de privacidad al crear una cuenta de peluquería
 * (RGPD art. 13, LOPDGDD art. 11), con el enlace a la política completa (ADR 0018).
 */
export async function AccountPrivacyNotice() {
  const t = await getTranslations("legal");
  return (
    <p className="hint">
      {t("accountNotice")} <Link href="/privacidad">{t("accountNoticeLink")}</Link>
    </p>
  );
}
