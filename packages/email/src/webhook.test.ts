import { describe, expect, it } from "vitest";
import { signWebhook, verifyWebhook } from "./webhook.ts";

const secret = `v1,whsec_${Buffer.from("secreto-de-prueba-con-32-bytes!!").toString("base64")}`;
const body = JSON.stringify({ hola: "mundo" });
const now = 1_800_000_000;

async function headers(overrides: { secret?: string; timestamp?: number; body?: string } = {}) {
  const timestamp = overrides.timestamp ?? now;
  return {
    "webhook-id": "msg_1",
    "webhook-timestamp": String(timestamp),
    "webhook-signature": await signWebhook(
      overrides.secret ?? secret,
      "msg_1",
      timestamp,
      overrides.body ?? body,
    ),
  };
}

describe("verifyWebhook", () => {
  it("acepta una firma válida y devuelve el cuerpo", async () => {
    expect(await verifyWebhook(secret, await headers(), body, now)).toEqual({ hola: "mundo" });
  });

  it("acepta la firma aunque venga junto a otras (rotación de secretos)", async () => {
    const h = await headers();
    h["webhook-signature"] = `v1,AAAA ${h["webhook-signature"]}`;
    expect(await verifyWebhook(secret, h, body, now)).not.toBeNull();
  });

  it("rechaza cuerpo alterado, otro secreto, firma ausente y secreto vacío", async () => {
    const otro = `v1,whsec_${Buffer.from("otro-secreto-distinto-de-32-bytes").toString("base64")}`;
    expect(await verifyWebhook(secret, await headers(), `${body} `, now)).toBeNull();
    expect(await verifyWebhook(secret, await headers({ secret: otro }), body, now)).toBeNull();
    expect(await verifyWebhook(secret, { "webhook-id": "msg_1" }, body, now)).toBeNull();
    expect(await verifyWebhook("", await headers(), body, now)).toBeNull();
  });

  it("rechaza marcas de tiempo de más de 5 minutos (repetición)", async () => {
    expect(
      await verifyWebhook(secret, await headers({ timestamp: now - 301 }), body, now),
    ).toBeNull();
    expect(
      await verifyWebhook(secret, await headers({ timestamp: now + 301 }), body, now),
    ).toBeNull();
    expect(
      await verifyWebhook(secret, await headers({ timestamp: now - 299 }), body, now),
    ).not.toBeNull();
  });
});
