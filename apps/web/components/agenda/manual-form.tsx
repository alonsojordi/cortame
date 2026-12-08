"use client";

import { useTranslations } from "next-intl";
import { startTransition, useActionState, useId, type FormEvent } from "react";
import { SERIES_INTERVALS } from "@cortame/core";
import { ErrorSummary } from "@/components/form/error-summary";
import { createAppointment, type ManualField, type ManualState } from "@/server/agenda/actions";

interface Props {
  salonId: string;
  serviceId: string;
  staffId: string;
  startsAt: string;
  time: string;
}

/**
 * Último paso de la cita apuntada por el salón (RF-21): nombre, móvil y, si se quiere,
 * email. Se envía con onSubmit + startTransition para que React no vacíe el formulario si
 * hay un error: nunca se pierde lo escrito.
 */
export function ManualAppointmentForm(props: Props) {
  const t = useTranslations("agenda");
  const id = useId();
  const [state, action, pending] = useActionState<ManualState, FormData>(createAppointment, {
    status: "idle",
  });

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  };

  const invalid = state.status === "invalid" ? state.fields : [];
  const errorId = (field: ManualField) => `${id}-${field}-error`;
  const describedBy = (field: ManualField, hint?: string) =>
    [
      hint,
      invalid.includes(field) ? errorId(field) : "",
      (field === "phone" || field === "email") && invalid.includes("contact")
        ? errorId("contact")
        : "",
    ]
      .filter(Boolean)
      .join(" ") || undefined;
  const noContact = invalid.includes("contact");
  const fieldError = (field: ManualField) =>
    invalid.includes(field) ? (
      <p className="field-error error" id={errorId(field)}>
        {t(`errors.${field}`)}
      </p>
    ) : null;

  return (
    <form className="stack booking-form" onSubmit={onSubmit} noValidate>
      <input type="hidden" name="salonId" value={props.salonId} />
      <input type="hidden" name="serviceId" value={props.serviceId} />
      <input type="hidden" name="staffId" value={props.staffId} />
      <input type="hidden" name="startsAt" value={props.startsAt} />

      {state.status === "taken" || state.status === "forbidden" || state.status === "error" ? (
        <ErrorSummary
          title={t(state.status === "error" ? "errors.generic" : `errors.${state.status}`)}
          items={[]}
          focusKey={state}
        />
      ) : null}
      {invalid.length > 0 ? (
        <ErrorSummary
          title={t("errors.review")}
          items={invalid.map((field) => ({
            target: `${id}-${field === "contact" ? "phone" : field}`,
            message: t(`errors.${field}`),
          }))}
          focusKey={state}
        />
      ) : null}

      <div className="field">
        <label htmlFor={`${id}-name`}>{t("name")}</label>
        <input
          id={`${id}-name`}
          name="name"
          type="text"
          autoComplete="off"
          required
          maxLength={80}
          aria-invalid={invalid.includes("name") ? true : undefined}
          aria-describedby={describedBy("name")}
        />
        {fieldError("name")}
      </div>
      <p className="hint">{t("contactHint")}</p>
      <div className="field">
        <label htmlFor={`${id}-phone`}>{t("phone")}</label>
        <input
          id={`${id}-phone`}
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="off"
          maxLength={30}
          aria-invalid={invalid.includes("phone") || noContact ? true : undefined}
          aria-describedby={describedBy("phone", `${id}-phone-hint`)}
        />
        <p className="hint" id={`${id}-phone-hint`}>
          {t("phoneHint")}
        </p>
        {fieldError("phone")}
      </div>
      <div className="field">
        <label htmlFor={`${id}-email`}>{t("email")}</label>
        <input
          id={`${id}-email`}
          name="email"
          type="email"
          autoComplete="off"
          maxLength={254}
          aria-invalid={invalid.includes("email") || noContact ? true : undefined}
          aria-describedby={describedBy("email")}
        />
        {fieldError("email")}
        {fieldError("contact")}
      </div>
      <div className="check">
        <input id={`${id}-walk-in`} name="walkIn" type="checkbox" />
        <label htmlFor={`${id}-walk-in`}>{t("walkIn")}</label>
      </div>

      <fieldset className="field">
        <legend>{t("repeatTitle")}</legend>
        <label htmlFor={`${id}-repeat-every`}>{t("repeatEvery")}</label>
        <select
          id={`${id}-repeat-every`}
          name="repeatEvery"
          defaultValue=""
          aria-invalid={invalid.includes("repeat") ? true : undefined}
          aria-describedby={describedBy("repeat", `${id}-repeat-hint`)}
        >
          <option value="">{t("repeatNone")}</option>
          {SERIES_INTERVALS.map((weeks) => (
            <option key={weeks} value={weeks}>
              {t("repeatWeeks", { count: weeks })}
            </option>
          ))}
        </select>
        <label htmlFor={`${id}-repeat-count`}>{t("repeatCount")}</label>
        <input
          id={`${id}-repeat-count`}
          name="repeatCount"
          type="number"
          inputMode="numeric"
          min={2}
          max={52}
          defaultValue={8}
        />
        <label htmlFor={`${id}-repeat-until`}>{t("repeatUntil")}</label>
        <input id={`${id}-repeat-until`} name="repeatUntil" type="date" />
        <p className="hint" id={`${id}-repeat-hint`}>
          {t("repeatHint")}
        </p>
        {fieldError("repeat")}
      </fieldset>

      <button className="button-primary booking-submit" type="submit" disabled={pending}>
        {pending
          ? t("submitting")
          : t.rich("submit", {
              time: props.time,
              hour: (chunks) => <span className="numeric-inline">{chunks}</span>,
            })}
      </button>
      <p className="visually-hidden" aria-live="polite">
        {pending ? t("submitting") : ""}
      </p>
    </form>
  );
}
