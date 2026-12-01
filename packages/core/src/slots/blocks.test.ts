import { describe, expect, it } from "vitest";
import type { ServicePhase } from "../schemas/service";
import { blocksBusyMinutes, blocksSpan, serviceBlocks } from "./blocks";

const tint: ServicePhase[] = [
  { kind: "active", durationMinutes: 20 },
  { kind: "processing", durationMinutes: 30 },
  { kind: "active", durationMinutes: 25 },
];

describe("serviceBlocks", () => {
  it("coloca cada fase a continuación de la anterior", () => {
    expect(serviceBlocks(tint, 0, 0)).toEqual([
      { kind: "active", offsetMinutes: 0, minutes: 20 },
      { kind: "processing", offsetMinutes: 20, minutes: 30 },
      { kind: "active", offsetMinutes: 50, minutes: 25 },
    ]);
  });

  it("el margen de limpieza se añade al final de la última fase", () => {
    const blocks = serviceBlocks(tint, 0, 10);
    expect(blocks.at(-1)).toEqual({ kind: "active", offsetMinutes: 50, minutes: 35 });
    expect(blocksSpan(blocks)).toBe(85);
  });

  it("el ajuste del profesional va a su fase activa más larga", () => {
    const blocks = serviceBlocks(tint, 10, 0);
    expect(blocks.map((b) => b.minutes)).toEqual([20, 30, 35]);
    expect(blocksSpan(blocks)).toBe(85);
  });

  it("con una fase activa más larga empatada, gana la primera", () => {
    const tie: ServicePhase[] = [
      { kind: "active", durationMinutes: 15 },
      { kind: "processing", durationMinutes: 20 },
      { kind: "active", durationMinutes: 15 },
    ];
    expect(serviceBlocks(tie, 5, 0).map((b) => b.minutes)).toEqual([20, 20, 15]);
  });

  it("un ajuste negativo no deja una fase por debajo de 5 minutos", () => {
    const blocks = serviceBlocks([{ kind: "active", durationMinutes: 10 }], -60, 0);
    expect(blocks).toEqual([{ kind: "active", offsetMinutes: 0, minutes: 5 }]);
  });

  it("las fases de exposición no cuentan como tiempo ocupado", () => {
    expect(blocksBusyMinutes(serviceBlocks(tint, 0, 5))).toBe(50);
  });

  it("un servicio de una sola fase ocupa fase + ajuste + limpieza, como siempre", () => {
    const blocks = serviceBlocks([{ kind: "active", durationMinutes: 30 }], 5, 5);
    expect(blocks).toEqual([{ kind: "active", offsetMinutes: 0, minutes: 40 }]);
  });
});
