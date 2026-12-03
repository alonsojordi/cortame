"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { SALON_SEARCH_MAX } from "@cortame/core";
import { useRouter } from "@/i18n/navigation";

const DEBOUNCE_MS = 350;

/**
 * Buscador interactivo (RF-3D): al escribir, los resultados se actualizan solos tras una
 * breve pausa. Sigue siendo un formulario GET normal: sin JavaScript se usa el botón, y el
 * botón de volver del móvil recuerda la búsqueda. Lo que se escribe solo viaja en la
 * dirección de la página y no se guarda (RNF-41).
 */
export function LiveSearch({
  defaultValue = "",
  action,
}: {
  defaultValue?: string;
  /** Dirección de /buscar en el idioma actual, para que el formulario funcione sin JavaScript. */
  action: string;
}) {
  const t = useTranslations("directory");
  const router = useRouter();
  const [value, setValue] = useState(defaultValue);
  const [pending, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  function onChange(next: string) {
    setValue(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const term = next.trim();
      // Con menos de 2 letras no se busca (la página avisa); con el cuadro vacío se limpia.
      if (term.length === 1) return;
      startTransition(() => {
        router.replace({ pathname: "/buscar", query: term ? { q: term } : {} }, { scroll: false });
      });
    }, DEBOUNCE_MS);
  }

  return (
    <form className="salon-search" role="search" method="get" action={action}>
      <div className="field">
        <label htmlFor="salon-search-q">{t("label")}</label>
        <p className="hint" id="salon-search-hint">
          {t("hint")}
        </p>
        <input
          id="salon-search-q"
          name="q"
          type="search"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          maxLength={SALON_SEARCH_MAX}
          autoComplete="off"
          aria-describedby="salon-search-hint"
          aria-busy={pending}
          enterKeyHint="search"
        />
      </div>
      <button type="submit" className="button-primary">
        {t("submit")}
      </button>
    </form>
  );
}
