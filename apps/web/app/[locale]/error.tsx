"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

/**
 * Pantalla de error de la aplicación (RNF-41, RNF-60). Mismo estilo que la 404. No enseña el
 * mensaje del error ni su identificador: pueden contener datos técnicos o personales.
 */
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const t = useTranslations("errorPage");
  return (
    <div className="stack">
      <h1>{t("title")}</h1>
      <p>{t("text")}</p>
      <button type="button" className="button-primary" onClick={reset}>
        {t("retry")}
      </button>
      <Link className="button-secondary" href="/">
        {t("action")}
      </Link>
    </div>
  );
}
