/** Colores de la paleta de profesionales (packages/tokens, staffColors). */
export const STAFF_COLOR_COUNT = 6;

/**
 * Número de color (0 a 5) de cada profesional en la agenda (RF-20). Respeta los que ya eligió
 * el salón; a los demás, por orden, les da el primer color de la paleta que nadie usa. Si hay
 * más profesionales que colores, los repite sin parar. `members` va en el orden del equipo.
 */
export function assignStaffColors(
  members: readonly { id: string; color: number | null }[],
): Map<string, number> {
  const result = new Map<string, number>();
  const used = new Set<number>();
  for (const member of members) {
    if (member.color !== null && member.color >= 0 && member.color < STAFF_COLOR_COUNT) {
      result.set(member.id, member.color);
      used.add(member.color);
    }
  }
  let position = 0;
  for (const member of members) {
    if (result.has(member.id)) continue;
    let color: number | undefined;
    for (let i = 0; i < STAFF_COLOR_COUNT; i++) {
      if (!used.has(i)) {
        color = i;
        break;
      }
    }
    if (color === undefined) color = position % STAFF_COLOR_COUNT;
    else used.add(color);
    result.set(member.id, color);
    position++;
  }
  return result;
}
