"use client";

import { useTranslations } from "next-intl";

/** Campo del código TOTP: teclado numérico y autocompletado de códigos de un solo uso. */
export function CodeField({ invalid }: { invalid: boolean }) {
  const t = useTranslations("mfa");
  return (
    <div className="field">
      <label htmlFor="code">{t("codeLabel")}</label>
      <input
        id="code"
        name="code"
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9 ]*"
        maxLength={7}
        dir="ltr"
        required
        aria-invalid={invalid ? true : undefined}
        aria-describedby={invalid ? "code-error" : undefined}
      />
      {invalid ? (
        <p id="code-error" className="error field-error" role="alert">
          {t("invalid")}
        </p>
      ) : null}
    </div>
  );
}
