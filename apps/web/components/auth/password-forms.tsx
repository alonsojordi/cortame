"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import {
  requestPasswordReset,
  signInWithPassword,
  signUpWithPassword,
  updatePassword,
  type PasswordFormState,
} from "@/server/auth/password-actions";
import { RememberField } from "./remember-field";

const idle: PasswordFormState = { status: "idle" };

/** Mensajes de error que puede devolver cada acción (claves de auth.password). */
const ERROR_KEYS = {
  invalidEmail: "invalidEmail",
  weak: "weak",
  wrong: "wrong",
  notConfirmed: "notConfirmed",
  same: "samePassword",
  error: "error",
} as const;

function ErrorMessage({ id, state }: { id: string; state: PasswordFormState }) {
  const t = useTranslations("auth.password");
  const key =
    state.status in ERROR_KEYS ? ERROR_KEYS[state.status as keyof typeof ERROR_KEYS] : null;
  if (!key) return null;
  return (
    <p id={id} className="error" role="alert">
      {t(key)}
    </p>
  );
}

function EmailField({ state, errorId }: { state: PasswordFormState; errorId: string }) {
  const t = useTranslations("auth.password");
  const invalid = state.status === "invalidEmail" || state.status === "wrong";
  return (
    <div className="field">
      <label htmlFor="email">{t("emailLabel")}</label>
      <input
        id="email"
        name="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        defaultValue={state.email ?? ""}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={invalid ? errorId : undefined}
      />
    </div>
  );
}

function NewPasswordField({ state, errorId }: { state: PasswordFormState; errorId: string }) {
  const t = useTranslations("auth.password");
  const invalid = state.status === "weak" || state.status === "same";
  return (
    <div className="field">
      <label htmlFor="password">{t("newPasswordLabel")}</label>
      <p className="hint" id="password-hint">
        {t("passwordHint")}
      </p>
      <input
        id="password"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        minLength={8}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={invalid ? `password-hint ${errorId}` : "password-hint"}
      />
    </div>
  );
}

/** Entrar con email y contraseña (ADR 0015). */
export function PasswordSignInForm() {
  const t = useTranslations("auth.password");
  const [state, action, pending] = useActionState(signInWithPassword, idle);
  const errorId = "password-signin-error";
  return (
    <form action={action} className="stack" noValidate>
      <EmailField state={state} errorId={errorId} />
      <div className="field">
        <label htmlFor="password">{t("passwordLabel")}</label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          aria-invalid={state.status === "wrong" ? true : undefined}
          aria-describedby={state.status === "wrong" ? errorId : undefined}
        />
      </div>
      <ErrorMessage id={errorId} state={state} />
      <RememberField id="remember-password" />
      <button className="button-primary" type="submit" disabled={pending}>
        {pending ? t("submitting") : t("submit")}
      </button>
    </form>
  );
}

/** Crear una cuenta con contraseña: llega un correo para confirmar el email. */
export function SignUpForm() {
  const t = useTranslations("auth.password");
  const [state, action, pending] = useActionState(signUpWithPassword, idle);
  const errorId = "signup-error";
  if (state.status === "sent") {
    return (
      <p role="status" aria-live="polite">
        {t("signUpSent")}
      </p>
    );
  }
  return (
    <form action={action} className="stack" noValidate>
      <EmailField state={state} errorId={errorId} />
      <NewPasswordField state={state} errorId={errorId} />
      <ErrorMessage id={errorId} state={state} />
      <button className="button-primary" type="submit" disabled={pending}>
        {pending ? t("signUpSubmitting") : t("signUpSubmit")}
      </button>
    </form>
  );
}

/** Pedir el enlace para crear una contraseña nueva. */
export function ResetRequestForm() {
  const t = useTranslations("auth.password");
  const [state, action, pending] = useActionState(requestPasswordReset, idle);
  const errorId = "reset-error";
  if (state.status === "sent") {
    return (
      <p role="status" aria-live="polite">
        {t("resetSent")}
      </p>
    );
  }
  return (
    <form action={action} className="stack" noValidate>
      <EmailField state={state} errorId={errorId} />
      <ErrorMessage id={errorId} state={state} />
      <button className="button-primary" type="submit" disabled={pending}>
        {pending ? t("resetSubmitting") : t("resetSubmit")}
      </button>
    </form>
  );
}

/** Guardar la contraseña nueva, con la sesión que abre el enlace del correo. */
export function ChangePasswordForm() {
  const t = useTranslations("auth.password");
  const [state, action, pending] = useActionState(updatePassword, idle);
  const errorId = "change-error";
  if (state.status === "saved") {
    return (
      <p className="notice" role="status" aria-live="polite">
        {t("changed")}
      </p>
    );
  }
  return (
    <form action={action} className="stack" noValidate>
      <NewPasswordField state={state} errorId={errorId} />
      {state.status === "error" ? (
        <p id={errorId} className="error" role="alert">
          {t("changeError")}
        </p>
      ) : (
        <ErrorMessage id={errorId} state={state} />
      )}
      <button className="button-primary" type="submit" disabled={pending}>
        {pending ? t("changeSubmitting") : t("changeSubmit")}
      </button>
    </form>
  );
}
