"use client";

import { useState } from "react";

type Theme = "light" | "dark";

/** Nombre de la cookie de preferencia de aspecto (ADR 0032). */
export const THEME_COOKIE = "cortame_tema";
const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

/**
 * Botón para cambiar entre modo claro y oscuro. El claro es el de por defecto para todos.
 * Solo cuando la persona pulsa se guarda la elección en una cookie de preferencia
 * (personalización de la interfaz elegida por el usuario, exenta según la guía de cookies de la
 * AEPD); el servidor la lee y pinta <html data-theme> ya en la primera respuesta, sin parpadeo.
 * El texto del botón dice a qué modo se cambia.
 */
export function ThemeToggle({
  initial,
  toDarkLabel,
  toLightLabel,
}: {
  initial: Theme;
  toDarkLabel: string;
  toLightLabel: string;
}) {
  const [theme, setTheme] = useState<Theme>(initial);

  function toggle() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${THEME_COOKIE}=${next}; Path=/; Max-Age=${ONE_YEAR_SECONDS}; SameSite=Lax${secure}`;
    setTheme(next);
  }

  return (
    <button type="button" className="theme-toggle" onClick={toggle}>
      {theme === "dark" ? toLightLabel : toDarkLabel}
    </button>
  );
}
