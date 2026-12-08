import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("shareHelp");
  return { title: t("metaTitle") };
}

const STEPS = [
  { title: "googleSite", keys: ["gs1", "gs2", "gs3", "gs4", "gs5"] },
  { title: "googleBooking", keys: ["gb1", "gb2", "gb3", "gb4"] },
] as const;

/** Fuentes oficiales de Google en las que se comprobaron los pasos (1 dic 2026). */
const SOURCES = [
  { key: "sourceLinks", href: "https://support.google.com/business/answer/6218037?hl=es" },
  { key: "sourcePolicies", href: "https://support.google.com/business/answer/13769188?hl=es" },
  { key: "sourceWebsite", href: "https://support.google.com/business/answer/16749279?hl=es" },
] as const;

/**
 * Ayuda para poner el enlace del salón en la ficha de Google y en Instagram (RF-3A). Texto
 * estático, sin cuenta ni cookies. Los pasos de Google están comprobados con su ayuda oficial.
 */
export default async function GoogleLinkHelpPage() {
  const t = await getTranslations("shareHelp");
  return (
    <main className="stack">
      <h1>{t("title")}</h1>
      <p>{t("intro")}</p>
      <p className="notice">{t("checked")}</p>

      {STEPS.map((section) => (
        <section key={section.title} className="stack" aria-labelledby={section.title}>
          <h2 id={section.title}>{t(section.title)}</h2>
          <ol>
            {section.keys.map((key) => (
              <li key={key}>{t(key)}</li>
            ))}
          </ol>
        </section>
      ))}

      <section className="stack" aria-labelledby="googleRules">
        <h2 id="googleRules">{t("googleRules")}</h2>
        <ul>
          {(["gr1", "gr2", "gr3", "gr4", "gr5"] as const).map((key) => (
            <li key={key}>{t(key)}</li>
          ))}
        </ul>
      </section>

      <section className="stack" aria-labelledby="instagram">
        <h2 id="instagram">{t("instagram")}</h2>
        <ol>
          {(["is1", "is2", "is3"] as const).map((key) => (
            <li key={key}>{t(key)}</li>
          ))}
        </ol>
        <p className="hint">{t("instagramNote")}</p>
      </section>

      <section className="stack" aria-labelledby="sources">
        <h2 id="sources">{t("sources")}</h2>
        <ul>
          {SOURCES.map((source) => (
            <li key={source.key}>
              <a
                className="link-block"
                href={source.href}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t(source.key)}
              </a>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
