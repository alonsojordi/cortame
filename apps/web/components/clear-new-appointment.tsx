"use client";

import { useEffect } from "react";

/** Gasta el aviso de «cita recién reservada»: borra su cookie para que una recarga no lo repita. */
export function ClearNewAppointment({ name, path }: { name: string; path: string }) {
  useEffect(() => {
    const secure = window.location.protocol === "https:" ? "; secure" : "";
    document.cookie = `${name}=; path=${path}; max-age=0; samesite=lax${secure}`;
  }, [name, path]);
  return null;
}
