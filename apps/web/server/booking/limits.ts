/** Límites de la reserva pública (RNF-22): 5 intentos cada 10 minutos por IP y 60 por hora por salón. */
export const BOOKING_LIMITS = {
  perIp: { limit: 5, windowSeconds: 600 },
  perSalon: { limit: 60, windowSeconds: 3600 },
} as const;

/** Cambios y cancelaciones desde el enlace de gestión, por IP (RNF-22). */
export const MANAGE_LIMITS = {
  perIp: { limit: 20, windowSeconds: 600 },
} as const;
