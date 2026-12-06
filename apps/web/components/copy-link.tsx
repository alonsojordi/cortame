"use client";

import { useState } from "react";

/** Botón para copiar un enlace; si el navegador no deja, el enlace sigue visible para copiarlo a mano. */
export function CopyLink({
  url,
  label,
  copiedLabel,
}: {
  url: string;
  label: string;
  copiedLabel: string;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <>
      <button
        type="button"
        className="button-secondary"
        data-url={url}
        onClick={() => {
          // Una dirección relativa (/cita/…) se completa con la del sitio en el navegador.
          const absolute = new URL(url, window.location.href).toString();
          navigator.clipboard?.writeText(absolute).then(
            () => setCopied(true),
            () => setCopied(false),
          );
        }}
      >
        {label}
      </button>
      <span role="status" className="hint">
        {copied ? copiedLabel : ""}
      </span>
    </>
  );
}
