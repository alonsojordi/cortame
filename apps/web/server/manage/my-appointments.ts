import "server-only";
import { cookies } from "next/headers";
import { serverEnv } from "../env";
import {
  addToken,
  MY_APPOINTMENTS_COOKIE,
  MY_APPOINTMENTS_MAX_AGE,
  parseTokens,
  serializeTokens,
} from "./my-appointments-cookie";
import { getManagedAppointment, type ManagedAppointment } from "./queries";
import { splitMyAppointments } from "./my-appointments-split";

export interface MyAppointment extends ManagedAppointment {
  token: string;
}

/** Guarda en este dispositivo el enlace de la cita recién reservada (ADR 0031). */
export async function rememberAppointment(token: string): Promise<void> {
  const store = await cookies();
  const current = parseTokens(store.get(MY_APPOINTMENTS_COOKIE)?.value);
  store.set(MY_APPOINTMENTS_COOKIE, serializeTokens(addToken(current, token)), {
    path: "/",
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production" || serverEnv().SITE_URL.startsWith("https:"),
    maxAge: MY_APPOINTMENTS_MAX_AGE,
  });
}

/** Borra la lista de este dispositivo. No cancela ninguna cita. */
export async function forgetAppointments(): Promise<void> {
  (await cookies()).delete({ name: MY_APPOINTMENTS_COOKIE, path: "/" });
}

/** Las citas de este dispositivo, separadas en próximas y pasadas. */
export async function getMyAppointments() {
  const store = await cookies();
  const tokens = parseTokens(store.get(MY_APPOINTMENTS_COOKIE)?.value);
  const found = await Promise.all(
    tokens.map(async (token) => {
      const appointment = await getManagedAppointment(token);
      return appointment ? { ...appointment, token } : null;
    }),
  );
  return splitMyAppointments(found.filter((a): a is MyAppointment => a !== null));
}
