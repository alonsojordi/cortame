"use client";

import { useEffect, useRef, type MouseEvent } from "react";

export interface ErrorSummaryItem {
  /** id del campo con el error: el enlace lo enfoca. */
  target: string;
  message: string;
}

interface Props {
  title: string;
  items: readonly ErrorSummaryItem[];
  /**
   * Cambia con cada respuesta del servidor (por ejemplo, el estado de useActionState): el
   * resumen recibe el foco cada vez, aunque los errores sean los mismos que antes.
   */
  focusKey: unknown;
}

/**
 * Resumen de errores encima del formulario (patrón de GOV.UK, elegido en la propuesta A1):
 * dice que hay que revisar algo y enlaza con cada campo marcado. Al aparecer recibe el foco
 * para que se vea en el móvil aunque el botón quede abajo (WCAG 3.3.1 y 3.3.3).
 */
export function ErrorSummary({ title, items, focusKey }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ref.current?.focus();
  }, [focusKey]);

  // El enlace enfoca el campo y deja su etiqueta a la vista, no solo el recuadro.
  const goTo = (event: MouseEvent<HTMLAnchorElement>, target: string) => {
    const field = document.getElementById(target);
    if (!field) return;
    event.preventDefault();
    const label = document.querySelector(`label[for="${CSS.escape(target)}"]`);
    (label ?? field).scrollIntoView({ block: "start" });
    field.focus({ preventScroll: true });
  };

  return (
    <div className="error-summary" ref={ref} tabIndex={-1}>
      <p className="error-summary-title" role="alert">
        {title}
      </p>
      {items.length > 0 ? (
        <ul>
          {items.map((item) => (
            <li key={item.target}>
              <a href={`#${item.target}`} onClick={(event) => goTo(event, item.target)}>
                {item.message}
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
