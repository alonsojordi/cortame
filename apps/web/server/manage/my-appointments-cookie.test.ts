import { describe, expect, it } from "vitest";
import {
  addToken,
  MY_APPOINTMENTS_MAX,
  parseTokens,
  serializeTokens,
} from "./my-appointments-cookie";

const token = (n: number) => String(n).padStart(43, "a");

describe("cookie de mis citas", () => {
  it("lee los tokens bien formados y descarta el resto", () => {
    const value = `${token(1)},basura,${token(2)},,<script>,${token(1)}`;
    expect(parseTokens(value)).toEqual([token(1), token(2)]);
  });

  it("sin cookie no hay citas", () => {
    expect(parseTokens(undefined)).toEqual([]);
    expect(parseTokens("")).toEqual([]);
  });

  it("pone la última reserva la primera y no repite", () => {
    expect(addToken([token(1), token(2)], token(2))).toEqual([token(2), token(1)]);
  });

  it("guarda como mucho 10 y quita las más antiguas", () => {
    let list: string[] = [];
    for (let i = 0; i < 15; i++) list = addToken(list, token(i));
    expect(list).toHaveLength(MY_APPOINTMENTS_MAX);
    expect(list[0]).toBe(token(14));
    expect(parseTokens(serializeTokens(list))).toEqual(list);
  });

  it("limita también lo que llega en una cookie manipulada", () => {
    const many = Array.from({ length: 50 }, (_, i) => token(i)).join(",");
    expect(parseTokens(many)).toHaveLength(MY_APPOINTMENTS_MAX);
  });
});
