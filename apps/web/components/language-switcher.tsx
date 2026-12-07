"use client";

import { isLocale, LOCALE_META, LOCALES } from "@cortame/i18n";
import { useLocale } from "next-intl";
import { useEffect, useRef, type KeyboardEvent } from "react";
import { Link, usePathname } from "@/i18n/navigation";

/**
 * Selector de idioma discreto, arriba a la derecha. Es un <details> con enlaces: se abre y
 * funciona sin JavaScript. Con JavaScript, además, se cierra con Escape (devolviendo el foco
 * al botón) y al pulsar fuera, como pide el patrón de divulgación de WAI-ARIA APG
 * (https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/).
 * Se vuelve a montar al cambiar de página o de idioma (key), así que se cierra solo.
 */
export function LanguageSwitcher({ label }: { label: string }) {
  const pathname = usePathname();
  const current = useLocale();

  return <LanguageMenu key={`${current}${pathname}`} label={label} pathname={pathname} />;
}

function LanguageMenu({ label, pathname }: { label: string; pathname: string }) {
  const current = useLocale();
  const details = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    function closeOnOutsideClick(event: PointerEvent) {
      const element = details.current;
      if (element?.open && event.target instanceof Node && !element.contains(event.target)) {
        element.open = false;
      }
    }
    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, []);

  function closeOnEscape(event: KeyboardEvent<HTMLDetailsElement>) {
    const element = details.current;
    if (event.key === "Escape" && element?.open) {
      element.open = false;
      element.querySelector("summary")?.focus();
      // Solo cierra la lista de idiomas, no el menú de la cabecera que la contiene.
      event.stopPropagation();
    }
  }

  return (
    <details ref={details} className="language-menu" onKeyDown={closeOnEscape}>
      <summary>
        <span className="visually-hidden">{label}: </span>
        <span lang={current}>{isLocale(current) ? LOCALE_META[current].nativeName : current}</span>
      </summary>
      <nav aria-label={label}>
        <ul>
          {LOCALES.map((locale) => (
            <li key={locale}>
              <Link
                href={pathname}
                locale={locale}
                lang={locale}
                hrefLang={locale}
                aria-current={locale === current ? "true" : undefined}
              >
                {LOCALE_META[locale].nativeName}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </details>
  );
}
