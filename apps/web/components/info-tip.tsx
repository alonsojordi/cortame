"use client";

import { useId, useState, type ReactNode } from "react";

/**
 * Título con una «i» al lado. Al tocarla (o con Intro o Espacio) se despliega la ayuda justo
 * debajo; no depende de pasar el ratón, así funciona en móvil, con teclado y con lector de
 * pantalla. Se cierra volviendo a pulsarla o con Escape.
 */
export function InfoTip({
  label,
  text,
  children,
}: {
  /** Nombre accesible del botón, p. ej. «Más información». */
  label: string;
  /** La ayuda que se muestra al abrir. */
  text: string;
  /** El título (h2…) al que acompaña. */
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div
      className="info-tip"
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          setOpen(false);
        }
      }}
    >
      <div className="info-tip-head">
        {children}
        <button
          type="button"
          className="info-tip-button"
          aria-label={label}
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
        >
          <span aria-hidden="true">i</span>
        </button>
      </div>
      <p id={id} className="info-tip-text" hidden={!open}>
        {text}
      </p>
    </div>
  );
}
