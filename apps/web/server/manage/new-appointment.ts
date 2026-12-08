import "server-only";
import { cookies } from "next/headers";
import { serverEnv } from "../env";
import {
  NEW_APPOINTMENT_COOKIE,
  NEW_APPOINTMENT_MAX_AGE,
  type NewAppointmentFlag,
} from "./new-appointment-flag";
import { managePath } from "./paths";

/** Deja el aviso de «cita recién reservada» para la página de esa cita (ADR 0044). */
export async function markNewAppointment(
  locale: string,
  token: string,
  hasEmail: boolean,
): Promise<void> {
  const flag: NewAppointmentFlag = hasEmail ? "con-email" : "sin-email";
  (await cookies()).set(NEW_APPOINTMENT_COOKIE, flag, {
    // Solo para la página de esa cita: el resto de la web no la recibe.
    path: managePath(locale, token),
    sameSite: "lax",
    // Sin httpOnly: la página la borra desde el navegador tras mostrar el aviso.
    httpOnly: false,
    secure: process.env.NODE_ENV === "production" || serverEnv().SITE_URL.startsWith("https:"),
    maxAge: NEW_APPOINTMENT_MAX_AGE,
  });
}
