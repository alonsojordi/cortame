"use client";

import { useTranslations } from "next-intl";
import { useActionState, useState, useTransition } from "react";
import {
  confirmTotpEnrollment,
  startTotpEnrollment,
  type EnrollState,
  type VerifyState,
} from "@/server/auth/mfa-actions";
import { CodeField } from "../code-field";

export function EnrollForm() {
  const t = useTranslations("mfa");
  const [started, setStarted] = useState<EnrollState>({ status: "idle" });
  const [starting, startTransition] = useTransition();
  const [state, confirmAction, pending] = useActionState(confirmTotpEnrollment, {
    status: "idle",
  } satisfies VerifyState);
  const current = started;

  if (current.status !== "ready") {
    return (
      <div className="stack">
        {current.status === "error" ? (
          <p className="error" role="alert">
            {t("setup.error")}
          </p>
        ) : null}
        {current.status === "demo" ? (
          // Cuenta demo compartida (ADR 0012): se enseña el paso, pero no se activa.
          <p className="notice" role="status">
            {t("setup.demoUnavailable")}
          </p>
        ) : null}
        <button
          className="button-primary"
          type="button"
          disabled={starting}
          onClick={() => startTransition(async () => setStarted(await startTotpEnrollment()))}
        >
          {starting ? t("setup.starting") : t("setup.start")}
        </button>
      </div>
    );
  }

  return (
    <form action={confirmAction} className="stack" noValidate>
      <p>{t("setup.scan")}</p>
      {/* El QR es un SVG en data: que genera Supabase; next/image no aporta nada aquí. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="qr" src={current.qrCode} alt={t("setup.qrAlt")} width={200} height={200} />
      <p>{t("setup.manual")}</p>
      <p>
        <code className="secret" dir="ltr" data-testid="totp-secret">
          {current.secret}
        </code>
      </p>
      <p>{t("setup.enter")}</p>
      <input type="hidden" name="factorId" value={current.factorId} />
      <CodeField invalid={state.status === "invalid"} />
      <button className="button-primary" type="submit" disabled={pending}>
        {pending ? t("checking") : t("setup.submit")}
      </button>
    </form>
  );
}
