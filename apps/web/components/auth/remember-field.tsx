import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

/**
 * Casilla «Recordarme en este dispositivo» (ADR 0018). Sin marcarla, la sesión se cierra al
 * cerrar el navegador. Marcarla es el consentimiento para la cookie persistente (LSSI-CE
 * art. 22.2): por eso empieza sin marcar y explica qué guarda, con enlace a la política.
 */
export function RememberField({ id }: { id: string }) {
  const t = useTranslations("auth.remember");
  const hintId = `${id}-hint`;
  return (
    <div className="privacy">
      <div className="check">
        <input id={id} name="remember" value="on" type="checkbox" aria-describedby={hintId} />
        <label htmlFor={id}>{t("label")}</label>
      </div>
      <p id={hintId} className="hint">
        {t("hint")}{" "}
        <Link href="/cookies" target="_blank">
          {t("link")}
        </Link>
      </p>
    </div>
  );
}
