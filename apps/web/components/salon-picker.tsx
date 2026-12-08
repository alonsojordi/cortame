"use client";

import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { Link } from "@/i18n/navigation";

/** A partir de cuántos salones sale la caja de búsqueda (RNF-62: no estorbar con pocos). */
export const SALON_SEARCH_FROM = 9;

function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

/**
 * «Mis salones»: la lista de salones de la persona. Con muchos salones añade una caja de
 * búsqueda; se filtra en el navegador sobre la lista ya cargada, sin enviar nada al servidor.
 */
export function SalonPicker({ salons }: { salons: { id: string; name: string }[] }) {
  const t = useTranslations("panel");
  const [query, setQuery] = useState("");
  const inputId = useId();
  const searchable = salons.length >= SALON_SEARCH_FROM;
  const needle = fold(query.trim());
  const visible = needle ? salons.filter((s) => fold(s.name).includes(needle)) : salons;

  return (
    <>
      {searchable ? (
        <div className="field" role="search">
          <label htmlFor={inputId}>{t("searchSalon")}</label>
          <input
            id={inputId}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value.slice(0, 80))}
            maxLength={80}
            autoComplete="off"
            enterKeyHint="search"
          />
        </div>
      ) : null}
      {visible.length === 0 ? (
        <p className="hint" role="status">
          {t("noSalonMatch")}
        </p>
      ) : (
        <ul className="choice-list salon-list">
          {visible.map((salon) => (
            <li key={salon.id}>
              <Link className="choice" href={`/panel/salones/${salon.id}`}>
                <span className="choice-name">{salon.name}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
