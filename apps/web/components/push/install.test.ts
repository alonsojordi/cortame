import { describe, expect, it } from "vitest";
import {
  INSTALL_DISMISSED_KEY,
  isIosDevice,
  isMobileDevice,
  rememberInstallDismissed,
  wasInstallDismissed,
} from "./install";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15";
const IPAD_AS_MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/120 Mobile";
const DESKTOP = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36";

describe("dispositivo", () => {
  it("reconoce iPhone y iPad, también el que se presenta como Mac", () => {
    expect(isIosDevice(IPHONE, 5)).toBe(true);
    expect(isIosDevice(IPAD_AS_MAC, 5)).toBe(true);
    expect(isIosDevice(IPAD_AS_MAC, 0)).toBe(false);
  });

  it("solo los móviles y tabletas ven el aviso", () => {
    expect(isMobileDevice(IPHONE, 5)).toBe(true);
    expect(isMobileDevice(ANDROID, 5)).toBe(true);
    expect(isMobileDevice(DESKTOP, 0)).toBe(false);
  });
});

describe("aviso cerrado", () => {
  function fakeStorage() {
    const data = new Map<string, string>();
    return {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
    };
  }

  it("recuerda que se cerró", () => {
    const storage = fakeStorage();
    expect(wasInstallDismissed(storage)).toBe(false);
    rememberInstallDismissed(storage);
    expect(storage.getItem(INSTALL_DISMISSED_KEY)).toBe("1");
    expect(wasInstallDismissed(storage)).toBe(true);
  });

  it("no rompe si el almacenamiento falla o no existe", () => {
    const broken = {
      getItem: () => {
        throw new Error("bloqueado");
      },
      setItem: () => {
        throw new Error("bloqueado");
      },
    };
    expect(wasInstallDismissed(broken)).toBe(false);
    expect(() => rememberInstallDismissed(broken)).not.toThrow();
    expect(wasInstallDismissed(null)).toBe(false);
    expect(() => rememberInstallDismissed(null)).not.toThrow();
  });
});
