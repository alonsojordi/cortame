"use client";

import { formatPhone, searchClients } from "@cortame/core";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { Link } from "@/i18n/navigation";

export interface ClientListRow {
  id: string;
  name: string;
  phone: string | null;
  erased: boolean;
  visits: number;
  noShows: number;
  /** Próxima cita ya formateada en el idioma de la persona. */
  nextLabel: string | null;
}

/**
 * Lista de clientes con búsqueda (RF-25). Se filtra en el navegador sobre la lista ya cargada:
 * así el nombre o el teléfono buscado nunca viaja en una URL, ni a los logs del servidor ni al
 * historial (RNF de privacidad).
 */
export function ClientList({ salonId, rows }: { salonId: string; rows: ClientListRow[] }) {
  const t = useTranslations("clients");
  const [query, setQuery] = useState("");
  const inputId = useId();
  const visible = searchClients(
    rows.filter((r) => query.trim() === "" || !r.erased),
    query,
  );

  return (
    <>
      <div className="field" role="search">
        <label htmlFor={inputId}>{t("searchLabel")}</label>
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

      <p className="hint" role="status">
        {rows.length === 0
          ? t("empty")
          : visible.length === 0
            ? t("noResults", { query: query.trim() })
            : t("count", { count: visible.length })}
      </p>

      {visible.length > 0 ? (
        <ul className="service-list">
          {visible.map((client) => (
            <li key={client.id}>
              <p className="service-name">
                <Link href={`/panel/salones/${salonId}/clientes/${client.id}`}>
                  {client.erased ? t("erasedName") : client.name}
                </Link>
              </p>
              <p className="service-meta">
                {client.erased ? null : (
                  <span dir="ltr" className="numeric">
                    {client.phone ? (
                      <span className="numeric-inline">{formatPhone(client.phone)}</span>
                    ) : (
                      t("noPhone")
                    )}
                  </span>
                )}
                <span>{t("visits", { count: client.visits })}</span>
                {client.noShows > 0 ? <span>{t("noShows", { count: client.noShows })}</span> : null}
                {client.nextLabel ? <span>{t("next", { date: client.nextLabel })}</span> : null}
              </p>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}
