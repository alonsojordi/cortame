/**
 * Ayudas del aviso para instalar Cortame (RF-48, ADR 0051). Funciones puras para poder
 * probarlas sin navegador.
 */

/** Clave del dispositivo donde se recuerda que la persona cerró el aviso. */
export const INSTALL_DISMISSED_KEY = "cortame-install-dismissed";

/** iPhone, iPad o iPod; iPadOS 13+ se presenta como Mac y se distingue por la pantalla táctil. */
export function isIosDevice(userAgent: string, maxTouchPoints: number): boolean {
  return /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
}

/** Móvil o tableta: iOS o Android. El escritorio nunca ve el aviso. */
export function isMobileDevice(userAgent: string, maxTouchPoints: number): boolean {
  return isIosDevice(userAgent, maxTouchPoints) || /Android/i.test(userAgent);
}

/** Lo que hace falta de `localStorage`; en navegación privada o con el acceso bloqueado puede fallar. */
interface DismissStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** ¿Ya cerró el aviso en este dispositivo? Si el almacenamiento falla, se trata como «no». */
export function wasInstallDismissed(storage: DismissStorage | null): boolean {
  try {
    return storage?.getItem(INSTALL_DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

/** Recuerda que cerró el aviso. Si no se puede guardar, el aviso solo se oculta hasta recargar. */
export function rememberInstallDismissed(storage: DismissStorage | null): void {
  try {
    storage?.setItem(INSTALL_DISMISSED_KEY, "1");
  } catch {
    // Sin almacenamiento no hay nada más que hacer.
  }
}
