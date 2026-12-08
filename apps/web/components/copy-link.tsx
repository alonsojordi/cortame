"use client";

import { useState } from "react";

/** Botón para copiar un enlace; si el navegador no deja, el enlace sigue visible para copiarlo a mano. */
export function CopyLink({
  url,
  label,
  copiedLabel,
  visibleLabel,
}: {
  url: string;
  label: string;
  copiedLabel: string;
  /** Texto corto del botón; el nombre accesible sigue siendo `label`. */
  visibleLabel?: string;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <>
      <button
        type="button"
        className="button-secondary"
        data-url={url}
        aria-label={visibleLabel ? label : undefined}
        onClick={() => {
          // Una dirección relativa (/cita/…) se completa con la del sitio en el navegador.
          const absolute = new URL(url, window.location.href).toString();
          navigator.clipboard?.writeText(absolute).then(
            () => setCopied(true),
            () => setCopied(false),
          );
        }}
      >
        {visibleLabel ?? label}
      </button>
      <span role="status" className="hint">
        {copied ? copiedLabel : ""}
      </span>
    </>
  );
}
