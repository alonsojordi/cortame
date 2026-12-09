"use client";

import { useState, useTransition } from "react";
import { Link } from "@/i18n/navigation";
import { loadClientHistory, type HistoryRowView } from "@/server/clients/history-actions";

/**
 * «Ver más» del historial de un cliente (RF-24): pide al servidor otras 20 citas, a partir de la
 * última que se ve, y las añade debajo. El texto del botón viene de la página (i18n).
 */
export function HistoryMore({
  salonId,
  clientId,
  initialCursor,
  moreLabel,
  errorLabel,
}: {
  salonId: string;
  clientId: string;
  initialCursor: string;
  moreLabel: string;
  errorLabel: string;
}) {
  const [rows, setRows] = useState<HistoryRowView[]>([]);
  const [cursor, setCursor] = useState<string | null>(initialCursor);
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();

  function more() {
    if (!cursor) return;
    start(async () => {
      const page = await loadClientHistory(salonId, clientId, cursor);
      if (!page) {
        setFailed(true);
        return;
      }
      setFailed(false);
      setRows((current) => [...current, ...page.rows]);
      setCursor(page.next);
    });
  }

  return (
    <>
      {rows.length > 0 ? (
        <ul className="appointment-list" data-testid="history-more">
          {rows.map((a) => (
            <li key={a.id} className="appointment">
              <span className="appointment-time">{a.time}</span>
              <span className="appointment-body">
                <span className="appointment-service">{a.day}</span>
                <span>{a.status}</span>
                <Link href={a.href}>{a.openLabel}</Link>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {failed ? (
        <p className="error" role="alert">
          {errorLabel}
        </p>
      ) : null}
      {cursor ? (
        <p>
          <button type="button" className="button-secondary" onClick={more} disabled={pending}>
            {moreLabel}
          </button>
        </p>
      ) : null}
    </>
  );
}
