import { getDirection } from "@cortame/i18n";
import { getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import Link from "next/link";
import { connection } from "next/server";
import { NotFoundView } from "@/components/not-found-view";
import { pickLocale } from "@/i18n/pick-locale";
import "@cortame/tokens/tokens.css";
import "./globals.css";

/**
 * 404 de las rutas sin idioma (las que el proxy no atiende: /api/…, archivos…). El idioma sale
 * de Accept-Language y, si no hay, castellano. Va dinámica para que Next.js ponga el nonce de la
 * CSP en sus scripts (RNF-21). Las direcciones normales (/ca/nada, /nada) las resuelve
 * app/[locale]/[...rest].
 */
export default async function RootNotFound() {
  await connection();
  const locale = pickLocale((await headers()).get("accept-language"));
  const t = await getTranslations({ locale, namespace: "common" });
  return (
    <html lang={locale} dir={getDirection(locale)} data-theme="light">
      <head>
        <title>{(await getTranslations({ locale, namespace: "notFound" }))("metaTitle")}</title>
      </head>
      <body>
        <header className="site-header">
          <div className="site-bar">
            <Link className="brand" href="/">
              <span className="brand-name">{t("appName")}</span>
            </Link>
          </div>
        </header>
        <main id="contenido">
          <NotFoundView locale={locale} />
        </main>
      </body>
    </html>
  );
}
