"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { removePushSubscription, savePushSubscription } from "@/server/push/actions";
import { urlBase64ToBytes } from "./vapid-key";

type Status = "loading" | "notConfigured" | "iosInstall" | "unsupported" | "denied" | "off" | "on";

/** Evento de Chrome y Edge para ofrecer la instalación (aún no es estándar: «Limited availability» en MDN). */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}

function isIos(): boolean {
  const ua = navigator.userAgent;
  // iPadOS 13+ se presenta como Mac: se distingue por la pantalla táctil.
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

async function detect(publicKey: string | null): Promise<Status> {
  if (!publicKey) return "notConfigured";
  // En iOS el aviso solo funciona con la web añadida a la pantalla de inicio (iOS 16.4+).
  if (isIos() && !isStandalone()) return "iosInstall";
  if (
    !("serviceWorker" in navigator) ||
    !("PushManager" in window) ||
    !("Notification" in window)
  ) {
    return "unsupported";
  }
  if (Notification.permission === "denied") return "denied";
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    const subscription = await registration?.pushManager.getSubscription();
    return subscription ? "on" : "off";
  } catch {
    return "off";
  }
}

/**
 * Activar los avisos de este dispositivo (RF-44) e instalar Cortame. El permiso se pide al
 * pulsar el botón, nunca al cargar la página: lo exigen Safari y Firefox.
 */
export function NotificationsPanel({ publicKey }: { publicKey: string | null }) {
  const t = useTranslations("notifications");
  const [status, setStatus] = useState<Status>("loading");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void detect(publicKey).then((next) => {
      if (cancelled) return;
      setStatus(next);
      // Solo se sabe si es iOS en el navegador, así que se lee después de montar.
      setIos(isIos() && !isStandalone());
    });
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as InstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => {
      cancelled = true;
      window.removeEventListener("beforeinstallprompt", onPrompt);
    };
  }, [publicKey]);

  const enable = useCallback(async () => {
    if (!publicKey) return;
    setBusy(true);
    setFailed(false);
    try {
      // Primero el permiso, directamente desde el clic (requisito de Safari).
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setStatus(permission === "denied" ? "denied" : "off");
        return;
      }
      await navigator.serviceWorker.register("/sw.js");
      const registration = await navigator.serviceWorker.ready;
      const subscription =
        (await registration.pushManager.getSubscription()) ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToBytes(publicKey),
        }));
      const saved = await savePushSubscription(subscription.toJSON());
      if (saved !== "ok") {
        await subscription.unsubscribe();
        setFailed(true);
        return;
      }
      setStatus("on");
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }, [publicKey]);

  const disable = useCallback(async () => {
    setBusy(true);
    setFailed(false);
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        await removePushSubscription(subscription.endpoint);
        await subscription.unsubscribe();
      }
      setStatus("off");
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }, []);

  const install = useCallback(async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    setInstallEvent(null);
  }, [installEvent]);

  return (
    <div className="stack">
      <section className="stack">
        <p>{t("privacy")}</p>
        {status === "loading" ? null : status === "on" || status === "off" ? (
          <>
            <p role="status">{status === "on" ? t("on") : t("off")}</p>
            <div>
              <button
                className={status === "on" ? "button-secondary" : "button-primary"}
                type="button"
                disabled={busy}
                onClick={status === "on" ? disable : enable}
              >
                {busy ? t("working") : status === "on" ? t("disable") : t("enable")}
              </button>
            </div>
          </>
        ) : (
          <p className="notice" role="status">
            {t(status)}
          </p>
        )}
        {failed ? (
          <p className="field-error" role="alert">
            {t("error")}
          </p>
        ) : null}
      </section>

      {installEvent || ios ? (
        <section className="stack" aria-labelledby="instalar-titulo">
          <h2 id="instalar-titulo">{t("installTitle")}</h2>
          <p>{t("installIntro")}</p>
          {installEvent ? (
            <div>
              <button className="button-secondary" type="button" onClick={install}>
                {t("install")}
              </button>
            </div>
          ) : (
            <p>{t("installIos")}</p>
          )}
        </section>
      ) : null}
    </div>
  );
}
