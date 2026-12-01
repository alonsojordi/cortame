import { z } from "zod";

/**
 * Versión vigente del contrato de encargo del tratamiento (RGPD art. 28, RNF-52, ADR 0018).
 * Es la fecha de la versión. La base de datos repite el mismo valor en
 * app.processing_agreement_version() (supabase/migrations/20261202000000_legal.sql): si
 * cambia el texto del contrato, cambian los dos a la vez, con una migración nueva.
 */
export const PROCESSING_AGREEMENT_VERSION = "2026-12-01";

/**
 * Meses sin ninguna cita tras los que se borra un cliente y su historial (RGPD art. 5.1.e,
 * RNF-55). La base de datos usa el mismo valor por defecto en app.purge_inactive_clients().
 */
export const CLIENT_RETENTION_MONTHS = 24;

/** La casilla del contrato en el alta del salón: solo vale marcada. */
export const agreementCheckboxSchema = z.literal("on");

/** Lo que el dueño envía al aceptar el contrato desde el panel. */
export const acceptAgreementSchema = z.object({
  salonId: z.uuid(),
  version: z.literal(PROCESSING_AGREEMENT_VERSION),
});
