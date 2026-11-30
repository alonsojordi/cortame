"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { inviteStaff, type InviteFormState } from "@/server/staff/invitation-actions";

const idle: InviteFormState = { status: "idle" };

/** Invitar a un profesional con su email (RF-06). */
export function StaffInviteForm({ salonId, staffId }: { salonId: string; staffId: string }) {
  const t = useTranslations("staffAccess");
  const [state, action, pending] = useActionState(inviteStaff, idle);
  const invalid = state.status === "invalidEmail";
  return (
    <form action={action} className="stack" noValidate>
      <input type="hidden" name="salonId" value={salonId} />
      <input type="hidden" name="staffId" value={staffId} />
      <div className="field">
        <label htmlFor="invite-email">{t("emailLabel")}</label>
        <input
          id="invite-email"
          name="email"
          type="email"
          autoComplete="off"
          inputMode="email"
          required
          defaultValue={state.email ?? ""}
          aria-invalid={invalid ? true : undefined}
          aria-describedby={invalid ? "invite-email-error" : undefined}
        />
      </div>
      {invalid ? (
        <p id="invite-email-error" className="error" role="alert">
          {t("invalidEmail")}
        </p>
      ) : null}
      <button className="button-primary" type="submit" disabled={pending}>
        {pending ? t("inviting") : t("invite")}
      </button>
    </form>
  );
}
