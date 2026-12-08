/**
 * Pone primero los salones que enseñan un hueco libre y después los demás, sin cambiar el orden
 * dentro de cada grupo (el listado es alfabético y Array.prototype.sort es estable).
 */
export function slotsFirst<T extends { quick: { slots: readonly unknown[] } | null }>(
  salons: readonly T[],
): T[] {
  const has = (salon: T) => (salon.quick?.slots.length ?? 0) > 0;
  return [...salons].sort((a, b) => Number(has(b)) - Number(has(a)));
}
