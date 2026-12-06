export { contrastRatio } from "./contrast.ts";

export const colors = {
  toalla: "#F3F5F4",
  acero: "#1D2B36",
  desinfectante: "#1C9A9A",
  desinfectanteTexto: "#0F6E6E",
  hueco: "#F2B84B",
  alerta: "#B3261E",
  blanco: "#FFFFFF",
} as const;

export const darkColors = {
  fondo: "#101C24",
  texto: "#E8EEEC",
  acento: "#3CC2BF",
  /** Rojo de error en modo oscuro: rojo coral; `alerta` sobre fondo oscuro no llega a 3:1. */
  error: "#FF7A70",
} as const;

/** Escala modular 1,25 sobre 16 px. Valores en rem redondeados a 4 decimales. */
export const fontSize = {
  "-2": "0.64rem",
  "-1": "0.8rem",
  "0": "1rem",
  "1": "1.25rem",
  "2": "1.5625rem",
  "3": "1.9531rem",
  "4": "2.4414rem",
  "5": "3.0518rem",
  "6": "3.8147rem",
} as const;

/** Escala de 4 px expresada en rem (16 px = 1rem). */
export const space = {
  "0": "0rem",
  "1": "0.25rem",
  "2": "0.5rem",
  "3": "0.75rem",
  "4": "1rem",
  "6": "1.5rem",
  "8": "2rem",
  "12": "3rem",
  "16": "4rem",
} as const;

export const radius = {
  pequeno: "4px",
  pildora: "9999px",
  recto: "0",
} as const;

export const minTarget = "44px" as const;

export const fontFamily = {
  condensada: '"Barlow Condensed", system-ui, sans-serif',
  texto: '"Atkinson Hyperlegible Next", system-ui, sans-serif',
} as const;
