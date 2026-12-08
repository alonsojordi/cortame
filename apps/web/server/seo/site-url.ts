import "server-only";
import { serverEnv } from "../env";

/**
 * Dirección pública del sitio para robots.txt y sitemap.xml. Si falta la configuración, devuelve
 * null: esos dos archivos no deben dar un error 500 a los buscadores.
 */
export function siteUrlOrNull(): string | null {
  try {
    return serverEnv().SITE_URL;
  } catch {
    return null;
  }
}
