import { getDirection, isLocale, LOCALE_META } from "@cortame/i18n";
import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { LanguageSwitcher } from "@/components/language-switcher";
import { isTestModeFromProcess } from "@/server/env/test-mode";
import "@cortame/tokens/tokens.css";
import "../globals.css";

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

  return (
    <html lang={locale} dir={getDirection(locale)}>
      <body>
        <a className="skip-link" href="#contenido">
          {tc("skipToContent")}
        </a>
        <NextIntlClientProvider>
          <header>
            {isTestModeFromProcess() ? (
              // Aviso de versión de prueba (ADR 0010, RGPD art. 5.1.c y 25), en todas las páginas.
              <p className="test-banner" role="note">
                {tc("testBanner")}
              </p>
            ) : null}
            <LanguageSwitcher label={t("change")} />
          </header>
          <main id="contenido">
            {LOCALE_META[locale].quality === "machine" ? (
              <p className="notice" role="note">
                {t("machineNotice")}
              </p>
            ) : null}
            {children}
          </main>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
