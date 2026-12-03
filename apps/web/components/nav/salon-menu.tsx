"use client";

import { useId, useState } from "react";
import { Link, usePathname } from "@/i18n/navigation";

export interface SalonMenuSection {
  href: string;
  label: string;
  exact?: boolean;
}

/**
 * Menú de las secciones de un salón. En escritorio es una columna lateral. En el móvil
 * enseña solo la sección actual con un botón «Menú» que despliega todas, para que nadie
 * tenga que adivinar que hay más a un lado. Sin JavaScript el menú sale desplegado.
 */
export function SalonMenu({
  name,
  navLabel,
  menuLabel,
  sections,
}: {
  name: string;
  navLabel: string;
  menuLabel: string;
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

  return (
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
  );
}
