/**
 * Parte un texto en trozos de cifras y de letras para poner las cifras en la tipografía de la marca
 * (Barlow Condensed, cero normal). Atkinson Hyperlegible Next trae el cero tachado y no hay ajuste
 * de fuente que lo evite (docs/05-diseno.md), así que las cifras de una dirección o un código
 * postal se envuelven aparte. Un grupo de cifras puede llevar espacios, puntos, comas o guiones
 * entre cifras («28 001», «12,50», «600-11-22-33»).
 */
export type TextPart = { text: string; digits: boolean };

export function splitDigits(text: string): TextPart[] {
  const parts: TextPart[] = [];
  const pattern = /\d+(?:[ ., -]\d+)*/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > last) parts.push({ text: text.slice(last, index), digits: false });
    parts.push({ text: match[0], digits: true });
    last = index + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), digits: false });
  return parts;
}
