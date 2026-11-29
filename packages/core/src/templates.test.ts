import { describe, expect, it } from "vitest";
import { servicePhasesSchema } from "./schemas/service";
import { SALON_KINDS, SERVICE_TEMPLATES } from "./templates";

describe("plantillas de servicios", () => {
  it.each(SALON_KINDS)("%s: todas las plantillas cumplen las reglas de fases y precio", (kind) => {
    const templates = SERVICE_TEMPLATES[kind];
    expect(templates.length).toBeGreaterThan(0);
    for (const template of templates) {
      expect(servicePhasesSchema.safeParse(template.phases).success, template.key).toBe(true);
      expect(template.bufferMinutes % 5, template.key).toBe(0);
      expect(template.priceCents).toBeGreaterThan(0);
    }
    expect(new Set(templates.map((t) => t.key)).size).toBe(templates.length);
  });

  it("la peluquería incluye un servicio por fases (RF-14)", () => {
    expect(
      SERVICE_TEMPLATES.peluqueria.some((t) => t.phases.some((p) => p.kind === "processing")),
    ).toBe(true);
  });
});
