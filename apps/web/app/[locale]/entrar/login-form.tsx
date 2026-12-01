"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { RememberField } from "@/components/auth/remember-field";
import { requestMagicLink, type MagicLinkState } from "@/server/auth/actions";

const initialState: MagicLinkState = { status: "idle" };

export function LoginForm() {
  const t = useTranslations("auth.login");
  const [state, formAction, pending] = useActionState(requestMagicLink, initialState);

  if (state.status === "sent") {
    return (
      <p role="status" aria-live="polite">
        {t("sent")}
      </p>
    );
  }

  const errorId = "email-error";
  const message =
    state.status === "invalid" ? t("invalidEmail") : state.status === "error" ? t("error") : null;

  return (
    <form action={formAction} className="stack" noValidate>
      <label htmlFor="email">{t("emailLabel")}</label>
      <input
        id="email"
        name="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        aria-invalid={state.status === "invalid" ? true : undefined}
        aria-describedby={message ? errorId : undefined}
      />
      {message ? (
        <p id={errorId} className="error field-error" role="alert">
          {message}
        </p>
      ) : null}
      <RememberField id="remember-link" />
      <button className="button-primary" type="submit" disabled={pending}>
        {pending ? t("sending") : t("submit")}
      </button>
    </form>
  );
}
