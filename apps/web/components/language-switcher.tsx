"use client";

import { LOCALE_META, LOCALES } from "@cortame/i18n";
import { useLocale } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";

/** Lista de idiomas con su nombre nativo. Funciona sin JavaScript (son enlaces). */
export function LanguageSwitcher({ label }: { label: string }) {
  const pathname = usePathname();
  const current = useLocale();

  return (
    <nav aria-label={label}>
      <ul className="languages">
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
  );
}
