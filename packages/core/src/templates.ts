import type { ServicePhase } from "./schemas/service";

/**
 * Plantillas de servicios para el asistente inicial (RF-03). Los nombres son claves de
 * packages/i18n (templates.services.*): se guardan en el idioma por defecto del salón.
 * Los precios son orientativos y el asistente pide revisarlos.
 */
export const SALON_KINDS = ["peluqueria", "barberia", "mixto"] as const;
export type SalonKind = (typeof SALON_KINDS)[number];

export const SERVICE_TEMPLATE_KEYS = [
  "corteMujer",
  "lavarPeinar",
  "tinteRaiz",
  "mechas",
  "tratamiento",
  "corteHombre",
  "corteBarba",
  "arregloBarba",
  "afeitado",
  "corteInfantil",
] as const;
export type ServiceTemplateKey = (typeof SERVICE_TEMPLATE_KEYS)[number];

export interface ServiceTemplate {
  key: ServiceTemplateKey;
  category: "corte" | "color" | "peinado" | "barba" | "tratamiento";
  priceCents: number;
  priceFrom: boolean;
  bufferMinutes: number;
  phases: ServicePhase[];
}

const active = (durationMinutes: number): ServicePhase => ({ kind: "active", durationMinutes });
const processing = (durationMinutes: number): ServicePhase => ({
  kind: "processing",
  durationMinutes,
});

const PELUQUERIA: ServiceTemplate[] = [
  {
    key: "corteMujer",
    category: "corte",
    priceCents: 2500,
    priceFrom: true,
    bufferMinutes: 5,
    phases: [active(45)],
  },
  {
    key: "lavarPeinar",
    category: "peinado",
    priceCents: 1800,
    priceFrom: false,
    bufferMinutes: 5,
    phases: [active(30)],
  },
  {
    key: "tinteRaiz",
    category: "color",
    priceCents: 3500,
    priceFrom: true,
    bufferMinutes: 5,
    phases: [active(20), processing(30), active(20)],
  },
  {
    key: "mechas",
    category: "color",
    priceCents: 6000,
    priceFrom: true,
    bufferMinutes: 10,
    phases: [active(45), processing(35), active(30)],
  },
  {
    key: "tratamiento",
    category: "tratamiento",
    priceCents: 2000,
    priceFrom: false,
    bufferMinutes: 5,
    phases: [active(30)],
  },
];

const BARBERIA: ServiceTemplate[] = [
  {
    key: "corteHombre",
    category: "corte",
    priceCents: 1400,
    priceFrom: false,
    bufferMinutes: 5,
    phases: [active(30)],
  },
  {
    key: "corteBarba",
    category: "corte",
    priceCents: 2000,
    priceFrom: false,
    bufferMinutes: 5,
    phases: [active(45)],
  },
  {
    key: "arregloBarba",
    category: "barba",
    priceCents: 1000,
    priceFrom: false,
    bufferMinutes: 5,
    phases: [active(20)],
  },
  {
    key: "afeitado",
    category: "barba",
    priceCents: 1500,
    priceFrom: false,
    bufferMinutes: 5,
    phases: [active(30)],
  },
  {
    key: "corteInfantil",
    category: "corte",
    priceCents: 1000,
    priceFrom: false,
    bufferMinutes: 5,
    phases: [active(20)],
  },
];

export const SERVICE_TEMPLATES: Record<SalonKind, ServiceTemplate[]> = {
  peluqueria: PELUQUERIA,
  barberia: BARBERIA,
  mixto: [...PELUQUERIA, ...BARBERIA.filter((t) => t.key !== "corteInfantil")],
};
