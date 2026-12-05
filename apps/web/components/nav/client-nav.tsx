"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Link, usePathname } from "@/i18n/navigation";

/** Páginas de quien busca peluquería. En el resto (reserva, panel, administración) no sale. */
const CLIENT_PAGES = ["/", "/buscar", "/peluquerias"];

interface Item {
  href: string;
  /** Rutas en las que esta opción queda marcada. */
  match: string[];
  label: "search" | "salons" | "forSalons";
  icon: ReactNode;
}

const stroke = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

const ITEMS: Item[] = [
  {
    href: "/",
    match: ["/", "/buscar"],
    label: "search",
    icon: (
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" {...stroke}>
        <circle cx="11" cy="11" r="6.5" />
        <path d="m16 16 4.5 4.5" />
      </svg>
    ),
  },
  {
    href: "/peluquerias",
    match: ["/peluquerias"],
    label: "salons",
    icon: (
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" {...stroke}>
        <path d="M5 6h14M5 12h14M5 18h14" />
      </svg>
    ),
  },
  {
    href: "/entrar",
    match: ["/entrar"],
    label: "forSalons",
    icon: (
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" {...stroke}>
        <circle cx="12" cy="8" r="3.5" />
        <path d="M5 20c0-3.5 3-6 7-6s7 2.5 7 6" />
      </svg>
    ),
  },
];

/**
 * Menú fijo para quien busca peluquería: pocas opciones, siempre a mano (abajo en el móvil,
 * bajo la cabecera en pantallas anchas). Solo sale en la portada, el buscador y el listado:
 * durante la reserva no hay nada que distraiga.
 */
export function ClientNav() {
  const t = useTranslations("nav");
  const pathname = usePathname();
  if (!CLIENT_PAGES.includes(pathname)) return null;
  return (
    <nav className="client-nav" aria-label={t("main")}>
      <ul>
        {ITEMS.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={item.match.includes(pathname) ? "page" : undefined}
            >
              {item.icon}
              <span>{t(item.label)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
