"use client";

import { useId, useState } from "react";
import { Link, usePathname } from "@/i18n/navigation";

export interface SalonMenuSection {
  href: string;
  label: string;
  exact?: boolean;
  /** Si lleva icono, sale en la barra de abajo del móvil; el resto va en «Más». */
  icon?: "home" | "agenda" | "appointments" | "clients";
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
  sections,
}: {
  name: string;
  navLabel: string;
  menuLabel: string;
  moreLabel: string;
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
        {moreOpen ? (
          <ul id={moreId} className="salon-tabs-more">
            {others.map((section) => (
              <li key={section.href}>
                <Link href={section.href} aria-current={isActive(section) ? "page" : undefined}>
                  {section.label}
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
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
              aria-controls={moreOpen ? moreId : undefined}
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
