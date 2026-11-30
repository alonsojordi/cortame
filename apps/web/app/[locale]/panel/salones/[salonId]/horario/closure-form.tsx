"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { ErrorSummary } from "@/components/form/error-summary";
import { addClosure, type ClosureFormState } from "@/server/hours/actions";

/** Añadir un día o varios de cierre (RF-05). "Hasta" es opcional: vacío = un solo día. */
export function ClosureForm({ salonId }: { salonId: string }) {
  const t = useTranslations("closures");
  const [state, formAction, pending] = useActionState<ClosureFormState, FormData>(addClosure, {
    error: null,
    values: null,
  });
  const values = state.values ?? { startsOn: "", endsOn: "", name: "" };
  const startError = state.error === "startsOn";
  const endError =
    state.error === "endsOn" || state.error === "order" || state.error === "tooLong"
      ? state.error
      : null;
  const summary = state.error === "limit" || state.error === "generic" ? state.error : null;

  return (
    <form action={formAction} className="stack" noValidate>
      {summary ? <ErrorSummary title={t(`errors.${summary}`)} items={[]} focusKey={state} /> : null}
      <input type="hidden" name="salonId" value={salonId} />
      <div className="phase">
        <div className="field">
          <label htmlFor="startsOn">{t("startsOn")}</label>
          <input
            id="startsOn"
            name="startsOn"
            type="date"
            required
            defaultValue={values.startsOn}
            aria-invalid={startError ? true : undefined}
            aria-describedby={startError ? "startsOn-error" : undefined}
          />
          {startError ? (
            <p id="startsOn-error" className="error field-error">
              {t("errors.startsOn")}
            </p>
          ) : null}
        </div>
        <div className="field">
          <label htmlFor="endsOn">{t("endsOn")}</label>
          <input
            id="endsOn"
            name="endsOn"
            type="date"
            defaultValue={values.endsOn === values.startsOn ? "" : values.endsOn}
            aria-invalid={endError ? true : undefined}
            aria-describedby={endError ? "endsOn-error" : "endsOn-hint"}
          />
          {endError ? (
            <p id="endsOn-error" className="error field-error">
              {t(`errors.${endError}`)}
            </p>
          ) : (
            <p id="endsOn-hint" className="hint">
              {t("endsOnHint")}
            </p>
          )}
        </div>
      </div>
      <div className="field">
        <label htmlFor="closure-name">{t("name")}</label>
        <input
          id="closure-name"
          name="name"
          type="text"
          maxLength={60}
          autoComplete="off"
          defaultValue={values.name}
        />
      </div>
      <button className="button-secondary" type="submit" disabled={pending}>
        {pending ? t("saving") : t("add")}
      </button>
    </form>
  );
}
