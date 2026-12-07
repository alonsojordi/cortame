/**
 * Presentación de teléfonos (RF-24). En base de datos y en los enlaces el teléfono va siempre en
 * E.164 (+34600123456); aquí solo se prepara lo que ve la persona y el enlace de WhatsApp.
 */

/** Móviles de España: 6xx y 71x–74x (el resto de 7xx son servicios y los 8xx/9xx, fijos). */
const SPAIN_MOBILE = /^\+34(?:6\d|7[1-4])\d{7}$/;
const SPAIN_NUMBER = /^\+34(\d{3})(\d{2})(\d{2})(\d{2})$/;

/** Teléfono con espacios legibles: +34600123456 → «600 12 34 56». Otros países, tal cual. */
export function formatPhone(e164: string): string {
  const spain = SPAIN_NUMBER.exec(e164);
  if (spain) return `${spain[1]} ${spain[2]} ${spain[3]} ${spain[4]}`;
  return e164;
}

/** Solo los móviles españoles se pueden dar por seguros: de otros países no se asume nada. */
export function isMobilePhone(e164: string): boolean {
  return SPAIN_MOBILE.test(e164);
}

/** Enlace wa.me (wa.me no admite el «+»), o null si no es un móvil. */
export function whatsappUrl(e164: string): string | null {
  return isMobilePhone(e164) ? `https://wa.me/${e164.slice(1)}` : null;
}
