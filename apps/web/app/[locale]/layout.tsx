import { ClientNav } from "@/components/nav/client-nav";
import { getDirection, isLocale, LOCALE_META } from "@cortame/i18n";
import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { AccountBar } from "@/components/nav/account-bar";
import { HeaderTools } from "@/components/nav/header-tools";
import { LanguageSwitcher } from "@/components/language-switcher";
import { THEME_COOKIE } from "@/components/theme";
import { ThemeToggle } from "@/components/theme-toggle";
import { Link } from "@/i18n/navigation";
import { isTestModeFromProcess } from "@/server/env/test-mode";
import "@cortame/tokens/tokens.css";
import "../globals.css";
import "../agenda-grid.css";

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
    title: { default: t("title"), template: `%s · ${t("title")}` },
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
  const tt = await getTranslations({ locale, namespace: "theme" });
  // Claro por defecto para todos; solo es oscuro si la persona lo eligió con el botón.
  const theme = (await cookies()).get(THEME_COOKIE)?.value === "dark" ? "dark" : "light";

  return (
    <html lang={locale} dir={getDirection(locale)} data-theme={theme}>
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
              </Link>
              <HeaderTools label={tn("accountMenu")}>
                <AccountBar />
                <LanguageSwitcher label={t("change")} />
                <ThemeToggle
                  initial={theme}
                  toDarkLabel={tt("toDark")}
                  toLightLabel={tt("toLight")}
                />
              </HeaderTools>
            </div>
          </header>
          <ClientNav />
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
