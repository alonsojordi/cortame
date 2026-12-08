"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Link, usePathname } from "@/i18n/navigation";

export interface SalonMenuSection {
  href: string;
  label: string;
  exact?: boolean;
  /** Si lleva icono, sale en la barra de abajo del móvil; el resto va en «Más». */
  icon?: "home" | "agenda" | "appointments" | "clients";
  /** Icono de trazo recto para la hoja «Más». */
  sheetIcon?: "reports" | "services" | "team" | "hours" | "share" | "data";
}

const stroke = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

const ICONS = {
  home: <path d="M4 11l8-7 8 7v9H4z" />,
  agenda: (
    <>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M4 10h16M9 3v4M15 3v4" />
    </>
  ),
  appointments: <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />,
  clients: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3 20c0-3 2.5-5 6-5s6 2 6 5M17 6a3 3 0 010 6M21 20c0-2.5-1.5-4-4-4.5" />
    </>
  ),
} as const;

const straight = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "square",
  strokeLinejoin: "miter",
} as const;

const SHEET_ICONS = {
  reports: <path d="M4 20V11M10 20V4M16 20v-6M2 20h20" />,
  services: <path d="M4 4h16v16H4zM8 9h8M8 13h8M8 17h4" />,
  team: <path d="M12 3l3 3-3 3-3-3zM5 21l2-8h10l2 8z" />,
  hours: <path d="M4 4h16v16H4zM12 8v5l3 2" />,
  share: <path d="M12 15V3M7 8l5-5 5 5M4 14v7h16v-7" />,
  data: <path d="M4 5h16v5H4zM4 14h16v5H4zM8 7.5h.01M8 16.5h.01" />,
} as const;

/**
 * Menú de las secciones de un salón. En escritorio es una columna lateral. En el móvil
 * enseña solo la sección actual con un botón «Menú» que despliega todas, para que nadie
 * tenga que adivinar que hay más a un lado. Sin JavaScript el menú sale desplegado.
 */
export function SalonMenu({
  name,
  navLabel,
  menuLabel,
  moreLabel,
  closeLabel,
  sections,
}: {
  name: string;
  navLabel: string;
  menuLabel: string;
  moreLabel: string;
  closeLabel: string;
  sections: SalonMenuSection[];
}) {
  const pathname = usePathname();
  const listId = useId();
  // El menú está abierto solo en la página donde se abrió: al elegir una sección, se recoge.
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === pathname;

  const isActive = (s: SalonMenuSection) =>
    s.exact ? pathname === s.href : pathname === s.href || pathname.startsWith(`${s.href}/`);
  const current = sections.filter(isActive).at(-1);
  const tabs = sections.filter((section) => section.icon);
  const others = sections.filter((section) => !section.icon);
  const moreId = useId();
  const moreActive = others.some(isActive);
  const moreOpen = openAt === `${pathname}#mas`;
  const sheet = useRef<HTMLDialogElement>(null);
  const moreButton = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  // La hoja es un <dialog> modal: el navegador atrapa el foco, cierra con Escape y deja el
  // resto de la página inerte. Al cerrarla, el foco vuelve al botón «Más».
  useEffect(() => {
    const dialog = sheet.current;
    if (!dialog) return;
    if (moreOpen && !dialog.open) dialog.showModal();
    if (!moreOpen && dialog.open) dialog.close();
  }, [moreOpen]);

  return (
    <>
      <nav className="salon-nav" aria-label={navLabel}>
        <p className="salon-nav-name">{name}</p>
        <button
          type="button"
          className="salon-nav-toggle"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => setOpenAt(open ? null : pathname)}
        >
          {menuLabel}
          {current ? `: ${current.label}` : ""}
        </button>
        <ul id={listId} data-open={open ? "true" : "false"}>
          {sections.map((section) => (
            <li key={section.href}>
              <Link href={section.href} aria-current={isActive(section) ? "page" : undefined}>
                {section.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {/* Móvil: barra fija abajo con lo más usado y «Más» con el resto (como en la parte del cliente). */}
      <nav className="salon-tabs" aria-label={navLabel}>
        <dialog
          ref={sheet}
          id={moreId}
          className="salon-sheet"
          aria-labelledby={titleId}
          onClose={() => {
            setOpenAt(null);
            moreButton.current?.focus();
          }}
          onClick={(event) => {
            // Un toque fuera de la hoja (en el fondo) la cierra.
            if (event.target === event.currentTarget) setOpenAt(null);
          }}
        >
          <div className="salon-sheet-head">
            <h2 id={titleId}>{moreLabel}</h2>
            <button type="button" onClick={() => setOpenAt(null)}>
              {closeLabel}
            </button>
          </div>
          <ul>
            {others.map((section) => (
              <li key={section.href}>
                <Link href={section.href} aria-current={isActive(section) ? "page" : undefined}>
                  {section.sheetIcon ? (
                    <svg
                      viewBox="0 0 24 24"
                      width="24"
                      height="24"
                      aria-hidden="true"
                      {...straight}
                    >
                      {SHEET_ICONS[section.sheetIcon]}
                    </svg>
                  ) : null}
                  <span>{section.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </dialog>
        <ul>
          {tabs.map((section) => (
            <li key={section.href}>
              <Link href={section.href} aria-current={isActive(section) ? "page" : undefined}>
                <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" {...stroke}>
                  {section.icon ? ICONS[section.icon] : null}
                </svg>
                <span>{section.label}</span>
              </Link>
            </li>
          ))}
          <li>
            <button
              type="button"
              aria-expanded={moreOpen}
              aria-haspopup="dialog"
              aria-controls={moreId}
              ref={moreButton}
              aria-current={moreActive ? "true" : undefined}
              onClick={() => setOpenAt(moreOpen ? null : `${pathname}#mas`)}
            >
              <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" {...stroke}>
                <path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="4" />
              </svg>
              <span>{moreLabel}</span>
            </button>
          </li>
        </ul>
      </nav>
    </>
  );
}
