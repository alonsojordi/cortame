import { describe, expect, it } from "vitest";
import { describeItems } from "./items";

describe("describeItems", () => {
  it("una cita de un servicio se describe como siempre", () => {
    expect(
      describeItems([{ position: 1, service_name: "Corte", staff: { name: "Toni" } }]),
    ).toEqual({ serviceName: "Corte", staffName: "Toni", count: 1 });
  });

  it("varios servicios: en orden, unidos con +, y los profesionales sin repetir", () => {
    expect(
      describeItems([
        { position: 2, service_name: "Corte", staff: { name: "Toni" } },
        { position: 1, service_name: "Tinte", staff: { name: "Toni" } },
        { position: 3, service_name: "Peinado", staff: { name: "Bea" } },
      ]),
    ).toEqual({ serviceName: "Tinte + Corte + Peinado", staffName: "Toni, Bea", count: 3 });
  });

  it("sin profesional (ficha borrada) no inventa un nombre", () => {
    expect(describeItems([{ position: 1, service_name: "Corte", staff: null }]).staffName).toBe("");
  });
});
