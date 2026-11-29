import { SALON_SEARCH_MAX } from "@cortame/core";
import { getLocale, getTranslations } from "next-intl/server";
import { getPathname } from "@/i18n/navigation";

/**
 * Buscador de salones (RF-3D). Un formulario GET normal: funciona sin JavaScript y el botón
 * de volver del móvil recuerda la búsqueda.
 */
export async function SalonSearchForm({ defaultValue = "" }: { defaultValue?: string }) {
  const [t, locale] = await Promise.all([getTranslations("directory"), getLocale()]);
  return (
    <form
      className="salon-search"
      role="search"
      method="get"
      action={getPathname({ href: "/buscar", locale })}
    >
      <div className="field">
        <label htmlFor="salon-search-q">{t("label")}</label>
        <p className="hint" id="salon-search-hint">
          {t("hint")}
        </p>
        <input
          id="salon-search-q"
          name="q"
          type="search"
          defaultValue={defaultValue}
          maxLength={SALON_SEARCH_MAX}
          autoComplete="off"
          aria-describedby="salon-search-hint"
          enterKeyHint="search"
        />
      </div>
      <button type="submit" className="button-primary">
        {t("submit")}
      </button>
    </form>
  );
}
