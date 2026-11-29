import { z } from "zod";

/**
 * Lo que la base de datos anuncia de la demo (public.demo_directory, ADR 0012): los correos
 * de las cuentas demo y las peluquerías demo. Se valida porque viene de fuera del proceso.
 */
export const demoDirectorySchema = z.object({
  manager_email: z.email(),
  admin_email: z.email(),
  salons: z.array(z.object({ name: z.string().min(1), slug: z.string().min(3) })),
});

export type DemoDirectory = z.infer<typeof demoDirectorySchema>;

export function parseDemoDirectory(value: unknown): DemoDirectory | null {
  const parsed = demoDirectorySchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
