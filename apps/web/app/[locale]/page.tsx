import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { LiveSearch } from "@/components/directory/live-search";
import { SalonResults } from "@/components/directory/salon-results";
import { getPathname, Link } from "@/i18n/navigation";
import { listSalonCities, listSalons, searchSalons } from "@/server/directory/queries";
import { slotsFirst } from "@/server/directory/order";
import { withQuickSlots } from "@/server/directory/quick-slots";

type Search = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("directory");
  return { title: t("listMetaTitle") };
}

/**
 * Página de inicio: listado público de peluquerías (RF-3D, ADR 0026): las que han elegido aparecer, con filtro
 * por población. Cada una lleva a su página de reserva, sin cuenta (RF-33). Los enlaces del
 * filtro son normales (?ciudad=…): funciona sin JavaScript.
 */
export default async function HomePage({ searchParams }: { searchParams: Search }) {
  const params = await searchParams;
  const raw = params.ciudad;
  const requested = typeof raw === "string" ? raw : "";
  const rawQuery = params.q;
  const query = typeof rawQuery === "string" ? rawQuery : "";
  // Con ?q= la página enseña el resultado de buscar por nombre o población (antes, /buscar).
  if (query.trim()) return <SearchResults query={query} />;
  const [t, locale, cities, salons] = await Promise.all([
    getTranslations("directory"),
    getLocale(),
    listSalonCities(),
    listSalons(requested),
  ]);
  // Solo vale una población que exista en la lista: lo demás se trata como "todas".
  const current =
    cities.find((c) => c.city.toLowerCase() === requested.trim().toLowerCase())?.city ?? null;
  const visible = current ? salons : requested.trim() ? [] : salons;
  const shown = slotsFirst(await withQuickSlots(visible));
  const showNoMatch = !current && requested.trim() !== "";

  return (
    <div className="stack directory">
      <h1>{t("listTitle")}</h1>
      <LiveSearch action={getPathname({ href: "/", locale })} />

      {cities.length > 0 ? (
        <nav aria-label={t("citiesLabel")}>
          <ul className="chips">
            <li>
              <Link className="chip" href="/" aria-current={current ? undefined : "true"}>
                {t("allCities")}
              </Link>
            </li>
            {cities.map((c) => (
              <li key={c.city}>
                <Link
                  className="chip"
                  href={`/?ciudad=${encodeURIComponent(c.city)}`}
                  aria-current={c.city === current ? "true" : undefined}
                >
                  {t("cityOption", { city: c.city, count: c.salons })}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}

      <section aria-labelledby="peluquerias-lista" className="stack">
        <h2 id="peluquerias-lista" className={current ? undefined : "visually-hidden"}>
          {current ? current : t("listTitle")}
        </h2>
        {shown.length === 0 ? (
          <p role="status">
            {showNoMatch ? t("listNoneCity", { city: requested.trim() }) : t("listNone")}
          </p>
        ) : (
          <>
            <p role="status" className="visually-hidden">
              {t("listCount", { count: shown.length })}
            </p>
            <SalonResults salons={shown} />
          </>
        )}
      </section>
    </div>
  );
}

/** Resultados de la búsqueda por nombre o población, en la propia página de inicio. */
async function SearchResults({ query }: { query: string }) {
  const [t, locale, found] = await Promise.all([
    getTranslations("directory"),
    getLocale(),
    searchSalons(query),
  ]);
  const results = found === null ? null : slotsFirst(await withQuickSlots(found));
  return (
    <div className="stack directory">
      <h1>{t("listTitle")}</h1>
      <LiveSearch defaultValue={query} action={getPathname({ href: "/", locale })} />
      {results === null ? (
        <p role="status">{t("tooShort")}</p>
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
              <SalonResults salons={results} />
            </>
          )}
        </section>
      )}
    </div>
  );
}
