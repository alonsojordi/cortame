"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { SubmitButton } from "@/components/submit-button";
import type { SaveSettingsState } from "@/server/admin/actions";

/**
 * Ajustes de la plataforma (ADR 0030). Un grupo de opciones por ajuste, para que se vea
 * claro qué está activo sin depender del color.
 */
export function AdminSettingsForm({
  action,
  whatsappReminders,
}: {
  action: (prev: SaveSettingsState, formData: FormData) => Promise<SaveSettingsState>;
  whatsappReminders: boolean;
}) {
  const t = useTranslations("admin.settings");
  const [state, formAction] = useActionState<SaveSettingsState, FormData>(action, "idle");
  return (
    <form action={formAction}>
      <fieldset>
        <legend>{t("whatsapp.legend")}</legend>
        <p className="hint">{t("whatsapp.hint")}</p>
        <label>
          <input
            type="radio"
            name="whatsappReminders"
            value="on"
            defaultChecked={whatsappReminders}
          />{" "}
          {t("whatsapp.on")}
        </label>
        <label>
          <input
            type="radio"
            name="whatsappReminders"
            value="off"
            defaultChecked={!whatsappReminders}
          />{" "}
          {t("whatsapp.off")}
        </label>
      </fieldset>
      <SubmitButton label={t("save")} pendingLabel={t("saving")} />
      {state === "saved" ? <p role="status">{t("saved")}</p> : null}
      {state === "error" ? (
        <p className="error" role="alert">
          {t("error")}
        </p>
      ) : null}
    </form>
  );
}
