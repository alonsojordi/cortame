import { ANY_STAFF } from "../schemas/booking";

/**
 * Con quién se apunta una cita desde la agenda (RF-21). Con una sola persona posible no hay
 * nada que elegir; si no, vale la elegida (si puede hacer el servicio) o «me da igual».
 */
export function resolveStaffChoice(
  optionIds: readonly string[],
  wanted: string | undefined,
): string {
  if (optionIds.length === 1 && optionIds[0]) return optionIds[0];
  return wanted && optionIds.includes(wanted) ? wanted : ANY_STAFF;
}

/**
 * La persona que se queda con una hora: la primera libre a la que quien apunta la cita puede
 * apuntar (`allowed`). Undefined si no hay ninguna.
 */
export function pickSlotStaff(
  slotStaffIds: readonly string[],
  allowed: ReadonlySet<string>,
): string | undefined {
  return slotStaffIds.find((id) => allowed.has(id));
}
