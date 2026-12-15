"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import {
  isIosDevice,
  isMobileDevice,
  rememberInstallDismissed,
  wasInstallDismissed,
} from "./install";

/** Evento de Chrome y Edge para ofrecer la instalación (aún no es estándar: «Limited availability» en MDN). */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}

function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const noSubscribe = () => () => undefined;

/** Datos del navegador: en el servidor no existen, así que ahí el aviso no sale. */
function eligibility(): "none" | "ios" | "android" {
  const ua = navigator.userAgent;
  const touch = navigator.maxTouchPoints;
  if (!isMobileDevice(ua, touch) || isStandalone() || wasInstallDismissed(storage())) return "none";
  return isIosDevice(ua, touch) ? "ios" : "android";
}

/**
 * Aviso para instalar Cortame en el móvil (RF-48, ADR 0051). Solo en el panel, solo en móvil
 * y solo si la web no está ya instalada. En Android (Chrome) sale cuando el navegador ofrece
 * instalar y el botón lanza ese diálogo; en iPhone y iPad, que no tienen botón, se explican los
 * dos pasos. Si se cierra, no vuelve a salir en este dispositivo.
 */
export function InstallPrompt() {
  const t = useTranslations("installPrompt");
  const device = useSyncExternalStore(noSubscribe, eligibility, () => "none" as const);
  const [closed, setClosed] = useState(false);
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);

  useEffect(() => {
    if (device !== "android") return;
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as InstallPromptEvent);
    };
    const onInstalled = () => setClosed(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, [device]);

  const dismiss = useCallback(() => {
    rememberInstallDismissed(storage());
    setClosed(true);
  }, []);

  const install = useCallback(async () => {
    if (!installEvent) return;
    try {
      await installEvent.prompt();
    } finally {
      setInstallEvent(null);
      setClosed(true);
    }
  }, [installEvent]);

  // En Android solo sale cuando el navegador ha ofrecido instalar; en iOS, siempre.
  const mode = closed ? "none" : device === "ios" ? "ios" : installEvent ? "android" : "none";
  if (mode === "none") return null;
  return (
    <section className="install-prompt" aria-labelledby="instalar-aviso">
      <h2 id="instalar-aviso">{t("title")}</h2>
      {mode === "ios" ? (
        <>
          <p>{t("iosStep1")}</p>
          <p>{t("iosStep2")}</p>
        </>
      ) : null}
      <div className="install-prompt-actions">
        {mode === "android" ? (
          <button type="button" className="button-primary" onClick={install}>
            {t("install")}
          </button>
        ) : null}
        <button type="button" className="button-secondary" onClick={dismiss}>
          {t("dismiss")}
        </button>
      </div>
    </section>
  );
}
