"use server";

import {
  bookingRequestSchema,
  comboBookingRequestSchema,
  nearestSlots,
  Temporal,
  type BookingRequest,
  type ComboBookingRequest,
} from "@cortame/core";
import { getLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { localDate, timeLabel } from "../../components/booking/format";
import type { PowChallenge } from "../../lib/proof-of-work";
import { sendAppointmentEmail } from "../email/appointment-emails";
import { notifyAppointment } from "../push/send";
import { createSupabaseAdminClient } from "../supabase/admin";
import { markNewAppointment } from "../manage/new-appointment";
import { managePath } from "../manage/paths";
import { rememberAppointment } from "../manage/my-appointments";
import { newManageToken } from "../manage/token";
import { clientIp } from "./ip";
import { BOOKING_LIMITS } from "./limits";
import { createPowChallenge, verifyPowSolution } from "./pow";
import { getAvailability, getBookingSalon, getComboAvailability } from "./queries";
import { bookingSecret, hmacHex } from "./secret";

/** Hueco cercano para volver a reservar con un toque, ya con su texto. */
export interface AlternativeSlot {
  startsAt: string;
  time: string;
  day: string;
}

export type BookingField = "name" | "phone" | "email" | "contact" | "privacy";

export type BookingState =
  | { status: "idle"; challenge: PowChallenge | null }
  | { status: "invalid"; fields: BookingField[]; challenge: PowChallenge | null }
  | { status: "taken"; alternatives: AlternativeSlot[]; challenge: PowChallenge | null }
  | { status: "rate" | "bot" | "error"; challenge: PowChallenge | null };

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function readChallenge(formData: FormData): PowChallenge {
  return {
    salt: text(formData, "powSalt"),
    challenge: text(formData, "powChallenge"),
    max: Number(text(formData, "powMax")),
    signature: text(formData, "powSignature"),
  };
}

/**
 * Reserva pública sin cuenta (RF-31, RF-33, RF-37). Orden de las comprobaciones:
 * campo trampa, datos (Zod, RNF-20), antibots (RNF-23), límite de tasa (RNF-22),
 * huecos recalculados (RF-32) y, por último, la reserva en Postgres, donde la restricción
 * de exclusión impide el solape aunque dos personas pulsen a la vez.
 * No se registra ningún dato personal.
 */
export async function bookAppointment(
  _prev: BookingState,
  formData: FormData,
): Promise<BookingState> {
  const secret = bookingSecret();
  const supabase = createSupabaseAdminClient();
  if (!secret || !supabase) return { status: "error", challenge: null };
  const fresh = () => createPowChallenge(secret);

  // Campo trampa invisible: una persona nunca lo rellena.
  if (text(formData, "website") !== "") return { status: "error", challenge: await fresh() };

  const alternative = text(formData, "otherStartsAt");
  const common = {
    staffId: text(formData, "staffId"),
    startsAt: alternative || text(formData, "startsAt"),
    name: text(formData, "name"),
    phone: text(formData, "phone"),
    email: text(formData, "email"),
    privacy: formData.get("privacy") ?? undefined,
  };
  // Con varios servicios (RF-15) el formulario envía `serviceIds`; con uno, `serviceId`.
  const serviceIds = text(formData, "serviceIds");
  const parsed = serviceIds
    ? comboBookingRequestSchema.safeParse({ ...common, serviceIds })
    : bookingRequestSchema.safeParse({ ...common, serviceId: text(formData, "serviceId") });
  if (!parsed.success) {
    const fields = new Set<BookingField>();
    for (const issue of parsed.error.issues) {
      const key = issue.path[0];
      if (
        key === "name" ||
        key === "phone" ||
        key === "email" ||
        key === "contact" ||
        key === "privacy"
      )
        fields.add(key);
    }
    // Zod no llega a comprobar el contacto si falla otro campo: se avisa igualmente.
    if (text(formData, "phone").trim() === "" && text(formData, "email").trim() === "") {
      fields.add("contact");
    }
    // Un id o una hora manipulados no son culpa de la persona: error genérico.
    if (fields.size === 0) return { status: "error", challenge: await fresh() };
    return { status: "invalid", fields: [...fields], challenge: await fresh() };
  }

  const challenge = readChallenge(formData);
  const solution = Number(text(formData, "powSolution"));
  if (!(await verifyPowSolution(secret, challenge, solution))) {
    return { status: "bot", challenge: await fresh() };
  }

  // Cada desafío vale una sola vez, y los intentos por IP y por salón tienen tope.
  const salon = await getBookingSalon(text(formData, "slug"));
  if (!salon) return { status: "error", challenge: await fresh() };
  const ipKey = hmacHex(secret, await clientIp());
  const checks = await Promise.all([
    supabase.rpc("hit_rate_limit", {
      p_key: `pow:${hmacHex(secret, challenge.salt)}`,
      p_limit: 1,
      p_window_seconds: 900,
    }),
    supabase.rpc("hit_rate_limit", {
      p_key: `book:ip:${ipKey}`,
      p_limit: BOOKING_LIMITS.perIp.limit,
      p_window_seconds: BOOKING_LIMITS.perIp.windowSeconds,
    }),
    supabase.rpc("hit_rate_limit", {
      p_key: `book:salon:${salon.id}`,
      p_limit: BOOKING_LIMITS.perSalon.limit,
      p_window_seconds: BOOKING_LIMITS.perSalon.windowSeconds,
    }),
  ]);
  const [powOnce, perIp, perSalon] = checks.map((c) => c.error === null && c.data === true);
  if (!powOnce) return { status: "bot", challenge: await fresh() };
  if (!perIp || !perSalon) return { status: "rate", challenge: await fresh() };

  return "serviceIds" in parsed.data
    ? bookCombo(salon, parsed.data, fresh)
    : book(salon, parsed.data, fresh);
}

function alternativesOf(
  days: Parameters<typeof nearestSlots>[0],
  start: Temporal.Instant,
  timeZone: string,
  locale: string,
): AlternativeSlot[] {
  return nearestSlots(days, start).map((s) => ({
    startsAt: s.start.toString(),
    time: timeLabel(s.start, timeZone),
    day: localDate(s.start, timeZone).toLocaleString(locale, { weekday: "short", day: "numeric" }),
  }));
}

/**
 * Reserva de varios servicios (RF-15). El motor de `packages/core` elige el orden y el
 * reparto entre profesionales; Postgres comprueba cada fase y no deja dos activas a la vez.
 */
async function bookCombo(
  salon: NonNullable<Awaited<ReturnType<typeof getBookingSalon>>>,
  request: ComboBookingRequest,
  fresh: () => Promise<PowChallenge>,
): Promise<BookingState> {
  const supabase = createSupabaseAdminClient();
  const services = request.serviceIds.flatMap(
    (id) => salon.services.find((s) => s.id === id) ?? [],
  );
  if (!supabase || services.length !== request.serviceIds.length) {
    return { status: "error", challenge: await fresh() };
  }

  const start = Temporal.Instant.from(request.startsAt);
  const day = start.toZonedDateTimeISO(salon.timeZone).toPlainDate();
  const nextWeek = day.add({ days: 7 });

  // RF-32: la hora tiene que seguir libre con los datos de ahora mismo.
  const days = await getComboAvailability(salon, services, request.staffId, day, nextWeek);
  const slot = days
    .flatMap((d) => d.slots)
    .find((s) => s.start.epochNanoseconds === start.epochNanoseconds);

  const locale = await getLocale();
  const taken = async (): Promise<BookingState> => {
    const latest = await getComboAvailability(salon, services, request.staffId, day, nextWeek);
    return {
      status: "taken",
      alternatives: alternativesOf(latest, start, salon.timeZone, locale),
      challenge: await fresh(),
    };
  };
  if (!slot) return taken();

  const { token, hash } = newManageToken();
  const { data, error } = await supabase
    .rpc("book_combo", {
      p_salon_id: salon.id,
      p_attempts: slot.plans.map((plan) =>
        plan.items.map((item) => ({
          service_id: item.serviceId,
          staff_id: item.staffId,
          offset_minutes: item.offsetMinutes,
        })),
      ),
      p_starts_at: start.toString(),
      p_client_name: request.name,
      p_client_phone: request.phone,
      p_client_email: request.email,
      p_locale: locale,
      p_manage_token_hash: hash,
    })
    .single();

  if (error?.code === "23P01") return taken();
  if (error || !data) return { status: "error", challenge: await fresh() };

  const appointmentId = data.appointment_id;
  after(() => sendAppointmentEmail("confirmed", appointmentId, token));
  after(() => notifyAppointment("booked", appointmentId));
  await rememberAppointment(token);
  await markNewAppointment(locale, token, Boolean(request.email));
  redirect(managePath(locale, token));
}

async function book(
  salon: NonNullable<Awaited<ReturnType<typeof getBookingSalon>>>,
  request: BookingRequest,
  fresh: () => Promise<PowChallenge>,
): Promise<BookingState> {
  const supabase = createSupabaseAdminClient();
  const service = salon.services.find((s) => s.id === request.serviceId);
  if (!supabase || !service) return { status: "error", challenge: await fresh() };

  const start = Temporal.Instant.from(request.startsAt);
  const day = start.toZonedDateTimeISO(salon.timeZone).toPlainDate();
  const nextWeek = day.add({ days: 7 });

  // RF-32: la hora tiene que seguir libre con los datos de ahora mismo.
  const days = await getAvailability(salon, service, request.staffId, day, nextWeek);
  const slot = days
    .flatMap((d) => d.slots)
    .find((s) => s.start.epochNanoseconds === start.epochNanoseconds);

  const locale = await getLocale();
  const taken = async (): Promise<BookingState> => {
    const latest = await getAvailability(salon, service, request.staffId, day, nextWeek);
    return {
      status: "taken",
      alternatives: alternativesOf(latest, start, salon.timeZone, locale),
      challenge: await fresh(),
    };
  };
  if (!slot) return taken();

  const { token, hash } = newManageToken();
  const { data, error } = await supabase
    .rpc("book_appointment", {
      p_salon_id: salon.id,
      p_service_id: service.id,
      p_staff_ids: slot.staffIds,
      p_starts_at: start.toString(),
      p_client_name: request.name,
      p_client_phone: request.phone,
      p_client_email: request.email,
      p_locale: locale,
      p_manage_token_hash: hash,
    })
    .single();

  if (error?.code === "23P01") return taken();
  if (error || !data) return { status: "error", challenge: await fresh() };

  // Correo de confirmación con el .ics (RF-34), después de responder: no retrasa la reserva.
  const appointmentId = data.appointment_id;
  after(() => sendAppointmentEmail("confirmed", appointmentId, token));
  after(() => notifyAppointment("booked", appointmentId));

  // La página del enlace hace de confirmación: así el cliente ya tiene a mano cómo
  // cambiar o cancelar, llegue o no el correo.
  await rememberAppointment(token);
  await markNewAppointment(locale, token, Boolean(request.email));
  redirect(managePath(locale, token));
}
