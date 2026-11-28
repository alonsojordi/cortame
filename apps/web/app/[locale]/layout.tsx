import { getDirection, isLocale, LOCALE_META, LOCALES } from "@cortame/i18n";
import { cssVariables } from "@cortame/tokens/css";
import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { LanguageSwitcher } from "@/components/language-switcher";
import "../globals.css";

const tokensCss = cssVariables();

export async function generateMetadata({ params }: LayoutProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "meta" });
  return { title: t("title"), description: t("description") };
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
  setRequestLocale(locale);

  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const t = await getTranslations({ locale, namespace: "language" });
  const tc = await getTranslations({ locale, namespace: "common" });

  return (
    <html lang={locale} dir={getDirection(locale)}>
      <head>
        <style nonce={nonce}>{tokensCss}</style>
      </head>
      <body>
        <a className="skip-link" href="#contenido">
          {tc("skipToContent")}
        </a>
        <NextIntlClientProvider>
          <header>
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

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}
