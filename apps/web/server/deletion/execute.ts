import "server-only";
import { createSupabaseAdminClient } from "../supabase/admin";
import { MEDIA_BUCKET } from "../share/media";

/**
 * Borra de verdad un salón cuya espera ha terminado (RF-65): primero sus archivos de Storage
 * (la API de Storage es la única forma; borrar filas desde SQL dejaría los archivos) y después,
 * en Postgres, el salón con todos sus datos y el justificante. Solo se llama desde código que ya
 * ha comprobado quién lo pide: el propietario desde su pantalla o la tarea programada con su
 * clave. Usa la clave secreta, así que nunca debe llegar al navegador. Sin datos personales en
 * errores ni logs (RNF-41).
 */
export async function executeSalonDeletion(
  salonId: string,
): Promise<{ ok: true; receiptId: string } | { ok: false }> {
  const admin = createSupabaseAdminClient();
  if (!admin) return { ok: false };

  // El vencimiento lo decide el reloj de Postgres, no el de la web, y se mira antes de tocar
  // Storage: si la baja se canceló o aún no vence, no se pierde ningún archivo.
  const { data: due, error: dueError } = await admin.rpc("due_salon_deletions");
  if (dueError || !due || !due.includes(salonId)) return { ok: false };

  const bucket = admin.storage.from(MEDIA_BUCKET);

  // Hasta 10 vueltas de 1000 archivos: un salón tiene un logo y una portada, y alguna versión vieja.
  for (let round = 0; round < 10; round += 1) {
    const { data: files, error } = await bucket.list(salonId, { limit: 1000 });
    if (error) return { ok: false };
    if (!files || files.length === 0) break;
    const removed = await bucket.remove(files.map((file) => `${salonId}/${file.name}`));
    if (removed.error) return { ok: false };
  }

  const { data, error } = await admin.rpc("execute_salon_deletion", { p_salon_id: salonId });
  if (error || !data) return { ok: false };
  return { ok: true, receiptId: data };
}
