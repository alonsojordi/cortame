"use client";

import { TIME_OPTIONS } from "@cortame/core";
import { useTranslations } from "next-intl";
import { startTransition, useActionState, useState, type FormEvent } from "react";
import { ErrorSummary } from "@/components/form/error-summary";
import { addTimeOff, type TimeOffFormState } from "@/server/hours/actions";

/**
 * Apuntar una ausencia o un bloqueo (RF-12). Por defecto, "Todo el día": basta con elegir
 * el día (y, si son varios, el último). Sin marcarlo, se eligen las horas de ese día.
 */
export function TimeOffForm({ salonId, staffId }: { salonId: string; staffId: string }) {
  const t = useTranslations("timeOff");
  const [state, formAction, pending] = useActionState<TimeOffFormState, FormData>(addTimeOff, {
    error: null,
    values: null,
  });
  const values = state.values ?? {
    allDay: true,
    startsOn: "",
    endsOn: "",
    startsAt: "10:00",
    endsAt: "11:00",
  };
  const [allDay, setAllDay] = useState(values.allDay);

  const startError = state.error === "startsOn";
  const endError =
    state.error === "endsOn" || state.error === "tooLong" || (allDay && state.error === "order")
      ? state.error
      : null;
  const timeError =
    state.error === "endsAt" || (!allDay && state.error === "order") ? state.error : null;
  const summary = state.error === "limit" || state.error === "generic" ? state.error : null;

  // Sin el reinicio automático del formulario tras la acción, para no perder lo marcado.
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => formAction(data));
  };

  return (
    <form action={formAction} onSubmit={onSubmit} className="stack" noValidate>
      {summary ? <ErrorSummary title={t(`errors.${summary}`)} items={[]} focusKey={state} /> : null}
      <input type="hidden" name="salonId" value={salonId} />
      <input type="hidden" name="staffId" value={staffId} />

      <div className="check">
        <input
          id="allDay"
          name="allDay"
          type="checkbox"
          checked={allDay}
          onChange={(e) => setAllDay(e.target.checked)}
        />
        <label htmlFor="allDay">{t("allDay")}</label>
      </div>

      <div className="phase">
        <div className="field">
          <label htmlFor="timeoff-startsOn">{allDay ? t("startsOn") : t("day")}</label>
          <input
            id="timeoff-startsOn"
            name="startsOn"
            type="date"
            required
            defaultValue={values.startsOn}
            aria-invalid={startError ? true : undefined}
            aria-describedby={startError ? "timeoff-startsOn-error" : undefined}
          />
          {startError ? (
            <p id="timeoff-startsOn-error" className="error field-error">
              {t("errors.startsOn")}
            </p>
          ) : null}
        </div>
        {allDay ? (
          <div className="field">
            <label htmlFor="timeoff-endsOn">{t("endsOn")}</label>
            <input
              id="timeoff-endsOn"
              name="endsOn"
              type="date"
              defaultValue={values.endsOn === values.startsOn ? "" : values.endsOn}
              aria-invalid={endError ? true : undefined}
              aria-describedby={endError ? "timeoff-endsOn-error" : "timeoff-endsOn-hint"}
            />
            {endError ? (
              <p id="timeoff-endsOn-error" className="error field-error">
                {t(`errors.${endError === "order" ? "orderDays" : endError}`)}
              </p>
            ) : (
              <p id="timeoff-endsOn-hint" className="hint">
                {t("endsOnHint")}
              </p>
            )}
          </div>
        ) : null}
      </div>

      {!allDay ? (
        <div className="phase">
          {(["startsAt", "endsAt"] as const).map((key) => (
            <div className="field" key={key}>
              <label htmlFor={`timeoff-${key}`}>{t(key)}</label>
              <select
                id={`timeoff-${key}`}
                name={key}
                className="numeric"
                defaultValue={values[key]}
                aria-invalid={timeError && key === "endsAt" ? true : undefined}
                aria-describedby={timeError && key === "endsAt" ? "timeoff-time-error" : undefined}
              >
                {TIME_OPTIONS.map((time) => (
                  <option key={time} value={time}>
                    {time}
                  </option>
                ))}
              </select>
            </div>
          ))}
          {timeError ? (
            <p id="timeoff-time-error" className="error field-error">
              {t("errors.orderTimes")}
            </p>
          ) : null}
        </div>
      ) : null}

      <button className="button-secondary" type="submit" disabled={pending}>
        {pending ? t("saving") : t("add")}
      </button>
    </form>
  );
}
