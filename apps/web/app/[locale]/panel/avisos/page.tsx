import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { NotificationsPanel } from "@/components/push/notifications-panel";
import { requirePanelSession } from "@/server/auth/guard";
import { pushConfig } from "@/server/push/send";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("notifications");
  return { title: t("metaTitle") };
}

/**
 * Avisos de este dispositivo e instalación de la app (RF-44, ADR 0022). Exige sesión y, al
 * owner con MFA, haberla verificado (RNF-01). La clave pública VAPID no es secreta: se pasa
 * al navegador para suscribirse. La privada nunca sale del servidor.
 */
export default async function NotificationsPage() {
  await requirePanelSession();
  const t = await getTranslations("notifications");
  const config = pushConfig();
  return (
    <div className="stack">
      <h1>{t("title")}</h1>
      <p>{t("intro")}</p>
      <NotificationsPanel publicKey={config?.publicKey ?? null} />
    </div>
  );
}
