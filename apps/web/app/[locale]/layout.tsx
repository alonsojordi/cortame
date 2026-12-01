import { getDirection, isLocale, LOCALE_META } from "@cortame/i18n";
import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { AccountBar } from "@/components/nav/account-bar";
import { LanguageSwitcher } from "@/components/language-switcher";
import { Link } from "@/i18n/navigation";
import { isTestModeFromProcess } from "@/server/env/test-mode";
import "@cortame/tokens/tokens.css";
import "../globals.css";

const LEGAL_LINKS = [
  { href: "/privacidad", key: "privacy" },
  { href: "/aviso-legal", key: "legalNotice" },
  { href: "/cookies", key: "cookies" },
  { href: "/accesibilidad", key: "accessibility" },
  { href: "/contrato-encargo", key: "agreement" },
] as const;

export async function generateMetadata({ params }: LayoutProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "meta" });
  return {
    title: t("title"),
    description: t("description"),
    // Modo prueba (ADR 0010): que ningún buscador indexe la versión de prueba.
    ...(isTestModeFromProcess() ? { robots: { index: false, follow: false } } : {}),
  };
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  // La CSP con nonce exige renderizado dinámico (guía oficial de CSP de Next.js).
  await connection();
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: "language" });
  const tc = await getTranslations({ locale, namespace: "common" });
  const tn = await getTranslations({ locale, namespace: "nav" });
  const tl = await getTranslations({ locale, namespace: "legal" });

  return (
    <html lang={locale} dir={getDirection(locale)}>
      <body>
        <a className="skip-link" href="#contenido">
          {tc("skipToContent")}
        </a>
        <NextIntlClientProvider>
          <header className="site-header">
            {isTestModeFromProcess() ? (
              // Aviso de versión de prueba (ADR 0010, RGPD art. 5.1.c y 25), en todas las páginas.
              <p className="test-banner" role="note">
                {tc("testBanner")}
              </p>
            ) : null}
            <div className="site-bar">
              <Link className="brand" href="/" aria-label={tn("home")}>
                <span className="brand-name">{tc("appName")}</span>
                {/* El peine al que le falta una púa: el hueco libre (05-diseno.md). */}
                <span className="brand-comb" aria-hidden="true" />
              </Link>
              <div className="site-tools">
                <AccountBar />
                <LanguageSwitcher label={t("change")} />
              </div>
            </div>
          </header>
          <main id="contenido">
            {LOCALE_META[locale].quality === "machine" ? (
              <p className="notice" role="note">
                {t("machineNotice")}
              </p>
            ) : null}
            {children}
          </main>
          {/* Textos legales en todas las páginas (RF-61, LSSI-CE art. 10, ADR 0018). */}
          <footer className="site-footer">
            <nav aria-label={tl("footerLabel")}>
              <ul className="footer-links">
                {LEGAL_LINKS.map(({ href, key }) => (
                  <li key={key}>
                    <Link href={href}>{tl(key)}</Link>
                  </li>
                ))}
              </ul>
            </nav>
          </footer>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
