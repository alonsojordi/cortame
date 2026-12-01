import { describe, expect, it } from "vitest";
import { urlBase64ToBytes } from "./vapid-key";

describe("urlBase64ToBytes", () => {
  it("convierte una clave pública VAPID en 65 bytes que empiezan por 0x04", () => {
    const key =
      "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM";
    const bytes = urlBase64ToBytes(key);
    expect(bytes.length).toBe(65);
    expect(bytes[0]).toBe(4);
  });

  it("entiende los caracteres - y _ de base64url", () => {
    expect(Array.from(urlBase64ToBytes("-_8"))).toEqual([251, 255]);
  });
});
