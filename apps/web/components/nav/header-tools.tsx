"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useLocale } from "next-intl";
import { usePathname } from "@/i18n/navigation";

/**
 * Herramientas de la cabecera (cuenta, idioma, modo oscuro). En escritorio salen en fila,
 * como siempre. En el móvil se recogen tras un solo botón con el icono de persona, para que
 * la cabecera sea de una fila. Sin JavaScript salen todas a la vista (ver globals.css).
 */
export function HeaderTools({ label, children }: { label: string; children: ReactNode }) {
  const pathname = `${useLocale()}${usePathname()}`;
  const listId = useId();
  const root = useRef<HTMLDivElement>(null);
  // Abierto solo en la página donde se abrió: al cambiar de página se recoge.
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === pathname;

  useEffect(() => {
    function closeOnOutsideClick(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpenAt(null);
    }
    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, []);

  function closeOnEscape(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape" && open) {
      setOpenAt(null);
      root.current?.querySelector("button")?.focus();
    }
  }

  return (
    <div ref={root} className="site-tools" onKeyDown={closeOnEscape}>
      <button
        type="button"
        className="site-tools-toggle"
        aria-label={label}
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpenAt(open ? null : pathname)}
      >
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          <circle cx="12" cy="8" r="3.5" />
          <path d="M5 20c0-3.5 3-6 7-6s7 2.5 7 6" />
        </svg>
      </button>
      <div id={listId} className="site-tools-panel" data-open={open ? "true" : "false"}>
        {children}
      </div>
    </div>
  );
}
