import { describe, expect, it } from "vitest";
import { parsePushConfig } from "./config";

const publicKey =
  "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM";
const privateKey = "UUxI4O8-FbRouAevSmBQ6o18hgE4nSG3qwvJTfKc-ls";

describe("parsePushConfig", () => {
  it("lee las tres variables", () => {
    expect(
      parsePushConfig({
        VAPID_PUBLIC_KEY: publicKey,
        VAPID_PRIVATE_KEY: privateKey,
        VAPID_SUBJECT: "mailto:hola@cortame.es",
      }),
    ).toEqual({ publicKey, privateKey, subject: "mailto:hola@cortame.es" });
  });

  it("deja los avisos apagados si falta algo", () => {
    expect(parsePushConfig({})).toBeNull();
    expect(
      parsePushConfig({ VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey }),
    ).toBeNull();
  });

  it("rechaza un contacto que no sea mailto: o https:", () => {
    const base = { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey };
    expect(parsePushConfig({ ...base, VAPID_SUBJECT: "hola@cortame.es" })).toBeNull();
    expect(parsePushConfig({ ...base, VAPID_SUBJECT: "http://cortame.es" })).toBeNull();
    expect(
      parsePushConfig({ ...base, VAPID_SUBJECT: "https://cortame.es/contacto" }),
    ).not.toBeNull();
  });
});
