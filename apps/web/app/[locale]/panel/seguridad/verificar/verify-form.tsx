"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { verifyTotp, type VerifyState } from "@/server/auth/mfa-actions";
import { CodeField } from "../code-field";

const initialState: VerifyState = { status: "idle" };

export function VerifyForm() {
  const t = useTranslations("mfa");
  const [state, formAction, pending] = useActionState(verifyTotp, initialState);
  return (
    <form action={formAction} className="stack" noValidate>
      <CodeField invalid={state.status === "invalid"} />
      <button className="button-primary" type="submit" disabled={pending}>
        {pending ? t("checking") : t("verify.submit")}
      </button>
    </form>
  );
}
