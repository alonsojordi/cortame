"use server";

import { pushSubscriptionSchema } from "@cortame/core";
import { getLocale } from "next-intl/server";
import { after } from "next/server";
import { z } from "zod";
import { requirePanelSession } from "../auth/guard";
import { sendTestPush } from "./send";

/**
 * Activar y desactivar los avisos de un dispositivo (RF-44, ADR 0022). Se llama desde el
 * navegador con la suscripción que acaba de crear. Se valida con Zod (RNF-20) y se guarda con
 * la sesión de la persona: Postgres comprueba que pertenece a un salón y la RLS impide tocar
 * dispositivos ajenos. Sin datos personales ni suscripciones en errores ni logs (RNF-41).
 */
export type PushActionResult = "ok" | "error";

export async function savePushSubscription(input: unknown): Promise<PushActionResult> {
  const session = await requirePanelSession();
  const parsed = pushSubscriptionSchema.safeParse(input);
  if (!parsed.success) return "error";
  const locale = await getLocale();
  const { endpoint, keys } = parsed.data;
  const { error } = await session.supabase.rpc("register_push_subscription", {
    p_endpoint: endpoint,
    p_p256dh: keys.p256dh,
    p_auth_secret: keys.auth,
    p_locale: locale,
  });
  if (error) return "error";
  // Aviso de prueba: confirma que funciona y evita que Safari retire el permiso por no
  // mostrar nada tras suscribirse (documentación de Apple sobre Web Push).
  after(() => sendTestPush(session.userId, endpoint));
  return "ok";
}

export async function removePushSubscription(endpoint: unknown): Promise<PushActionResult> {
  const session = await requirePanelSession();
  const parsed = z.url().max(2048).safeParse(endpoint);
  if (!parsed.success) return "error";
  const { error } = await session.supabase
    .from("push_subscriptions")
    .delete()
    .eq("endpoint", parsed.data);
  return error ? "error" : "ok";
}
