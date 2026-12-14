"use client";

import { useFormStatus } from "react-dom";

/**
 * Botón de un formulario con Server Action. Mientras se envía, se desactiva y cambia el
 * texto, para que nadie pulse dos veces. Sin JavaScript, el formulario funciona igual.
 */
export function SubmitButton({
  label,
  pendingLabel,
  className = "button-primary",
  ariaLabel,
}: {
  label: string;
  pendingLabel: string;
  className?: string;
  /** Nombre accesible más largo que el texto visible (que debe ir dentro de él). */
  ariaLabel?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className={className}
      disabled={pending}
      aria-disabled={pending}
      aria-label={ariaLabel}
    >
      {pending ? pendingLabel : label}
    </button>
  );
}
