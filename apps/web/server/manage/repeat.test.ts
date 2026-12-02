import { describe, expect, it } from "vitest";
import { repeatQuery } from "./repeat";

describe("repeatQuery", () => {
  it("un servicio: el mismo servicio y el mismo profesional", () => {
    expect(repeatQuery([{ position: 1, service_id: "s1", staff_id: "p1" }])).toEqual({
      servicio: "s1",
      profesional: "p1",
    });
  });

  it("varios servicios con el mismo profesional", () => {
    expect(
      repeatQuery([
        { position: 2, service_id: "s2", staff_id: "p1" },
        { position: 1, service_id: "s1", staff_id: "p1" },
      ]),
    ).toEqual({ servicios: "s1,s2", profesional: "p1" });
  });

  it("varios servicios con distintos profesionales: me da igual", () => {
    expect(
      repeatQuery([
        { position: 1, service_id: "s1", staff_id: "p1" },
        { position: 2, service_id: "s2", staff_id: "p2" },
      ]),
    ).toEqual({ servicios: "s1,s2" });
  });

  it("sin profesional (ficha borrada) no inventa uno", () => {
    expect(repeatQuery([{ position: 1, service_id: "s1", staff_id: null }])).toEqual({
      servicio: "s1",
    });
  });

  it("si un servicio se borró no hay nada que repetir", () => {
    expect(repeatQuery([{ position: 1, service_id: null, staff_id: "p1" }])).toBeNull();
    expect(repeatQuery([])).toBeNull();
  });
});
