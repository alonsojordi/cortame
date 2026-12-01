import "server-only";
import { Temporal } from "@cortame/core";
import { DEFAULT_LOCALE, isLocale, loadMessages } from "@cortame/i18n";
import { sendNotification } from "web-push";
import { localDate, longDate, timeLabel } from "../../components/booking/format";
import { createSupabaseAdminClient } from "../supabase/admin";
import { parsePushConfig, type PushConfig } from "./config";
import { buildPushPayload, type PushKind } from "./payload";

export type PushResult = "sent" | "skipped" | "failed";

interface Subscription {
  id: string;
  endpoint: string;
  p256dh: string;
  auth_secret: string;
  locale: string;
}

/** Configuración VAPID del servidor, o null si no están las claves. */
export function pushConfig(): PushConfig | null {
  return parsePushConfig(process.env);
}

/** Dirección de una página del panel en el idioma del dispositivo (castellano sin prefijo). */
function panelUrl(locale: string, path: string): string {
  return `${locale === "es" ? "" : `/${locale}`}${path}`;
}

/**
 * Envía un aviso a un dispositivo. Devuelve true si se entregó al servicio de avisos.
 * Si el servicio responde 404 o 410 la suscripción ya no existe (la persona la quitó o el
 * navegador la caducó): se borra para no insistir (RFC 8030, sección 5.4).
 */
async function deliver(
  config: PushConfig,
  subscription: Subscription,
  payload: string,
  remove: (id: string) => Promise<void>,
): Promise<boolean> {
  try {
    await sendNotification(
      {
        endpoint: subscription.endpoint,
        keys: { p256dh: subscription.p256dh, auth: subscription.auth_secret },
      },
      payload,
      {
        vapidDetails: {
          subject: config.subject,
          publicKey: config.publicKey,
          privateKey: config.privateKey,
        },
        // Un aviso de una cita que ya no importa no vale la pena entregarlo a las 24 h.
        TTL: 60 * 60 * 6,
        timeout: 5000,
        urgency: "normal",
      },
    );
    return true;
  } catch (error) {
    const status =
      typeof error === "object" && error !== null && "statusCode" in error
        ? (error as { statusCode: unknown }).statusCode
        : null;
    if (status === 404 || status === 410) await remove(subscription.id);
    // Nunca se registra el endpoint, que es un secreto, ni el contenido (RNF-41).
    return false;
  }
}

/**
 * Avisa al equipo del salón de una cita nueva o cancelada por el cliente (RF-44): la
 * propiedad, la recepción y el profesional de la cita. Se llama después de responder
 * (after() de Next.js), así que un servicio de avisos lento o caído nunca retrasa ni rompe
 * la reserva, igual que los correos (RF-34).
 */
export async function notifyAppointment(
  kind: Exclude<PushKind, "test">,
  appointmentId: string,
): Promise<PushResult> {
  const config = pushConfig();
  const supabase = createSupabaseAdminClient();
  if (!config || !supabase) return "skipped";

  const { data: appointment } = await supabase
    .from("appointments")
    .select(
      "id, salon_id, starts_at, salons(name, time_zone), appointment_items(position, service_name, staff_id)",
    )
    .eq("id", appointmentId)
    .maybeSingle();
  const salon = appointment?.salons;
  const item = appointment
    ? [...appointment.appointment_items].sort((a, b) => a.position - b.position)[0]
    : null;
  if (!appointment || !salon || !item) return "skipped";

  const staffIds = appointment.appointment_items
    .map((i) => i.staff_id)
    .filter((id): id is string => id !== null);
  const [{ data: managers }, { data: assigned }] = await Promise.all([
    supabase
      .from("memberships")
      .select("user_id")
      .eq("salon_id", appointment.salon_id)
      .in("role", ["owner", "reception"]),
    staffIds.length > 0
      ? supabase
          .from("staff")
          .select("user_id")
          .eq("salon_id", appointment.salon_id)
          .in("id", staffIds)
      : Promise.resolve({ data: [] as { user_id: string | null }[] }),
  ]);
  const candidates = [
    ...new Set(
      [...(managers ?? []), ...(assigned ?? [])]
        .map((row) => row.user_id)
        .filter((id): id is string => id !== null),
    ),
  ];
  if (candidates.length === 0) return "skipped";
  // Solo quien sigue siendo miembro de este salón: staff.user_id lo puede escribir la propiedad.
  const { data: members } = await supabase
    .from("memberships")
    .select("user_id")
    .eq("salon_id", appointment.salon_id)
    .in("user_id", candidates);
  const userIds = (members ?? []).map((row) => row.user_id);
  if (userIds.length === 0) return "skipped";

  const { data: subscriptions } = await supabase
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth_secret, locale")
    .in("user_id", userIds);
  if (!subscriptions || subscriptions.length === 0) return "skipped";

  const start = Temporal.Instant.from(appointment.starts_at);
  const remove = async (id: string) => {
    await supabase.from("push_subscriptions").delete().eq("id", id);
  };

  const results = await Promise.all(
    subscriptions.map(async (subscription) => {
      const locale = isLocale(subscription.locale) ? subscription.locale : DEFAULT_LOCALE;
      const payload = buildPushPayload(kind, locale, await loadMessages(locale), {
        salonName: salon.name,
        dateLabel: longDate(localDate(start, salon.time_zone), locale),
        timeLabel: timeLabel(start, salon.time_zone),
        serviceName: appointment.appointment_items
          .toSorted((a, b) => a.position - b.position)
          .map((i) => i.service_name)
          .join(" + "),
        url: panelUrl(
          locale,
          `/panel/salones/${appointment.salon_id}/agenda/cita/${appointment.id}`,
        ),
        tag: `${kind}-${appointment.id}`,
      });
      return deliver(config, subscription, JSON.stringify(payload), remove);
    }),
  );
  return results.some(Boolean) ? "sent" : "failed";
}

/** Aviso de prueba al activar los avisos: confirma que funcionan y cumple la norma de Safari. */
export async function sendTestPush(userId: string, endpoint: string): Promise<PushResult> {
  const config = pushConfig();
  const supabase = createSupabaseAdminClient();
  if (!config || !supabase) return "skipped";
  const { data } = await supabase
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth_secret, locale")
    .eq("user_id", userId)
    .eq("endpoint", endpoint)
    .maybeSingle();
  if (!data) return "skipped";
  const locale = isLocale(data.locale) ? data.locale : DEFAULT_LOCALE;
  const payload = buildPushPayload("test", locale, await loadMessages(locale), {
    salonName: "",
    dateLabel: "",
    timeLabel: "",
    serviceName: "",
    url: panelUrl(locale, "/panel/avisos"),
    tag: "prueba",
  });
  const ok = await deliver(config, data, JSON.stringify(payload), async (id) => {
    await supabase.from("push_subscriptions").delete().eq("id", id);
  });
  return ok ? "sent" : "failed";
}
