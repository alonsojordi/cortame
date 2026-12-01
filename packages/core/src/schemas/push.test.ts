import { describe, expect, it } from "vitest";
import { isPushServiceUrl, pushSubscriptionSchema } from "./push";

const p256dh =
  "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM";
const auth = "tBHItJI5svbpez7KI4CCXg";

describe("pushSubscriptionSchema", () => {
  it("acepta lo que devuelve PushSubscription.toJSON()", () => {
    const parsed = pushSubscriptionSchema.safeParse({
      endpoint: "https://fcm.googleapis.com/fcm/send/abc",
      expirationTime: null,
      keys: { p256dh, auth },
    });
    expect(parsed.success).toBe(true);
  });

  it("rechaza un endpoint que no sea https", () => {
    const parsed = pushSubscriptionSchema.safeParse({
      endpoint: "http://push.example.com/x",
      keys: { p256dh, auth },
    });
    expect(parsed.success).toBe(false);
  });

  it("rechaza claves con caracteres o longitud que no son base64url", () => {
    const endpoint = "https://push.example.com/x";
    expect(
      pushSubscriptionSchema.safeParse({ endpoint, keys: { p256dh: "corta", auth } }).success,
    ).toBe(false);
    expect(
      pushSubscriptionSchema.safeParse({ endpoint, keys: { p256dh, auth: `${auth}+/` } }).success,
    ).toBe(false);
  });

  it("rechaza un endpoint demasiado largo", () => {
    const endpoint = `https://push.example.com/${"a".repeat(2100)}`;
    expect(pushSubscriptionSchema.safeParse({ endpoint, keys: { p256dh, auth } }).success).toBe(
      false,
    );
  });

  it("solo acepta servicios de avisos de navegadores", () => {
    for (const ok of [
      "https://fcm.googleapis.com/fcm/send/abc",
      "https://updates.push.services.mozilla.com/wpush/v2/abc",
      "https://web.push.apple.com/abc",
      "https://db5p.notify.windows.com/?token=abc",
    ]) {
      expect(isPushServiceUrl(ok), ok).toBe(true);
    }
    for (const bad of [
      "https://localhost/x",
      "https://127.0.0.1/x",
      "https://169.254.169.254/latest",
      "https://fcm.googleapis.com:8443/x",
      "https://user@fcm.googleapis.com/x",
      "https://fcm.googleapis.com.evil.com/x",
      "https://evilpush.apple.com.example.org/x",
      "http://fcm.googleapis.com/x",
    ]) {
      expect(isPushServiceUrl(bad), bad).toBe(false);
    }
  });
});
