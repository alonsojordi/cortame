"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter as useRawRouter } from "next/navigation";
import { SALON_SEARCH_MAX } from "@cortame/core";
import { useRouter } from "@/i18n/navigation";

const SUGGEST_MS = 200;
const RESULTS_MS = 350;

interface Suggestion {
  kind: "city" | "salon";
  label: string;
  /** Población: cuántas peluquerías tiene. Salón: su población. */
  salons?: number;
  city?: string | null;
  href: string;
}

/**
 * Buscador con sugerencias (RF-3D): mientras se escribe salen poblaciones y peluquerías que
 * encajan; elegir una población lleva a sus peluquerías y elegir una peluquería, a su reserva.
 * Con `live`, los resultados de la página se actualizan solos tras una pausa. Sigue siendo un
 * formulario GET normal: sin JavaScript se usa el botón, y el botón de volver del móvil
 * recuerda la búsqueda. Lo que se escribe solo viaja en la dirección de la página y en la
 * petición de sugerencias, y no se guarda (RNF-41).
 */
export function LiveSearch({
  defaultValue = "",
  action,
  live = true,
}: {
  defaultValue?: string;
  /** Dirección de la página de inicio en el idioma actual, para que el formulario funcione sin JavaScript. */
  action: string;
  /** Actualizar los resultados de la página al escribir (en la página de inicio). */
  live?: boolean;
}) {
  const t = useTranslations("directory");
  const locale = useLocale();
  const router = useRouter();
  const rawRouter = useRawRouter();
  const listId = useId();
  const [value, setValue] = useState(defaultValue);
  const [items, setItems] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [pending, startTransition] = useTransition();
  const resultsTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const suggestTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const controller = useRef<AbortController | undefined>(undefined);

  useEffect(
    () => () => {
      clearTimeout(resultsTimer.current);
      clearTimeout(suggestTimer.current);
      controller.current?.abort();
    },
    [],
  );

  function suggest(term: string) {
    clearTimeout(suggestTimer.current);
    controller.current?.abort();
    if (term.length < 2) {
      setItems([]);
      setOpen(false);
      return;
    }
    suggestTimer.current = setTimeout(async () => {
      const abort = new AbortController();
      controller.current = abort;
      try {
        const response = await fetch(
          `/api/sugerencias?${new URLSearchParams({ q: term, l: locale })}`,
          { signal: abort.signal },
        );
        if (!response.ok) return;
        const data: { suggestions?: Suggestion[] } = await response.json();
        const next = data.suggestions ?? [];
        setItems(next);
        setActive(-1);
        setOpen(next.length > 0);
      } catch {
        // Sin sugerencias no pasa nada: la búsqueda normal sigue funcionando.
      }
    }, SUGGEST_MS);
  }

  function onChange(next: string) {
    setValue(next);
    const term = next.trim();
    suggest(term);
    if (!live) return;
    clearTimeout(resultsTimer.current);
    resultsTimer.current = setTimeout(() => {
      // Con menos de 2 letras no se busca (la página avisa); con el cuadro vacío se limpia.
      if (term.length === 1) return;
      startTransition(() => {
        router.replace({ pathname: "/", query: term ? { q: term } : {} }, { scroll: false });
      });
    }, RESULTS_MS);
  }

  function choose(item: Suggestion) {
    clearTimeout(resultsTimer.current);
    setOpen(false);
    rawRouter.push(item.href);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      setOpen(false);
      return;
    }
    if (items.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActive((index) => (index + 1) % items.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      setActive((index) => (index <= 0 ? items.length - 1 : index - 1));
    } else if (event.key === "Enter" && open && active >= 0) {
      event.preventDefault();
      const item = items[active];
      if (item) choose(item);
    }
  }

  const showList = open && items.length > 0;

  return (
    <form className="salon-search" role="search" method="get" action={action}>
      <div className="field search-field">
        <label htmlFor="salon-search-q">{t("label")}</label>
        <input
          id="salon-search-q"
          name="q"
          type="search"
          placeholder={t("placeholder")}
          role="combobox"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={onKeyDown}
          onBlur={() => setOpen(false)}
          maxLength={SALON_SEARCH_MAX}
          autoComplete="off"
          aria-autocomplete="list"
          aria-expanded={showList}
          aria-controls={listId}
          aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
          aria-busy={pending}
          enterKeyHint="search"
        />
        <ul
          id={listId}
          role="listbox"
          aria-label={t("suggestions")}
          className="suggestions"
          hidden={!showList}
        >
          {items.map((item, index) => (
            <li
              key={`${item.kind}-${item.href}`}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              data-active={index === active ? "true" : undefined}
              // Se evita que el campo pierda el foco antes de registrar el clic.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(item)}
            >
              <span className="suggestion-name">{item.label}</span>
              <span className="suggestion-detail">
                {item.kind === "city"
                  ? t("listCount", { count: item.salons ?? 0 })
                  : (item.city ?? "")}
              </span>
            </li>
          ))}
        </ul>
        <p aria-live="polite" className="visually-hidden">
          {showList ? t("suggestionsCount", { count: items.length }) : ""}
        </p>
      </div>
      <button type="submit" className="button-primary">
        {t("submit")}
      </button>
    </form>
  );
}
