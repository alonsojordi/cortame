import "server-only";
import { headers } from "next/headers";

/** IP de quien llama. En Vercel la pone la plataforma; nunca se guarda en claro. */
export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}
