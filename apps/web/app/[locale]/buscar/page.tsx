import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { SalonSearchForm } from "@/components/directory/salon-search-form";
import { Link } from "@/i18n/navigation";
import { bookingPath } from "@/server/booking/paths";
import { searchSalons } from "@/server/directory/queries";

type Search = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("directory");
  return { title: t("metaTitle") };
}

/**
 * Buscador de salones para clientes (RF-3D, ADR 0013). Solo salen los salones que lo han
 * activado. Cada resultado lleva a la página de reserva de siempre, sin cuenta (RF-33).
 */
export default async function SearchPage({ searchParams }: { searchParams: Search }) {
  const raw = (await searchParams).q;
  const query = typeof raw === "string" ? raw : "";
  const [t, locale, results] = await Promise.all([
    getTranslations("directory"),
    getLocale(),
    searchSalons(query),
  ]);

  return (
    <div className="stack directory">
      <h1>{t("title")}</h1>
      <SalonSearchForm defaultValue={query} />
      <p>
        <Link href="/peluquerias">{t("browse")}</Link>
      </p>
      {results === null ? (
        query.trim() ? (
          <p role="status">{t("tooShort")}</p>
        ) : null
      ) : (
        <section aria-labelledby="resultados" className="stack">
          <h2 id="resultados">{t("results")}</h2>
          {results.length === 0 ? (
            <div role="status" className="stack">
              <p>{t("none", { query: query.trim() })}</p>
              <p className="hint">{t("noneHint")}</p>
            </div>
          ) : (
            <>
              <p role="status" className="visually-hidden">
                {t("count", { count: results.length })}
              </p>
              <ul className="choice-list">
                {results.map((salon) => (
                  <li key={salon.slug}>
                    <a className="choice" href={bookingPath(locale, salon.slug)}>
                      <span className="choice-name">{salon.name}</span>
                      {salon.address ? <span>{salon.address}</span> : null}
                    </a>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}
    </div>
  );
}
