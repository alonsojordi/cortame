"use client";

import { TIME_OPTIONS, WEEKDAYS, type Weekday } from "@cortame/core";
import { useTranslations } from "next-intl";
import { startTransition, useActionState, useState, type FormEvent } from "react";
import { ErrorSummary } from "@/components/form/error-summary";
import type { WeekFormState } from "@/server/hours/actions";
import type { WeekFormValues } from "@/server/hours/week-form";

/**
 * Horario semanal (RF-05, RF-12): un bloque por día con "Abierto" y sus horas. El descanso
 * de mediodía es un segundo tramo opcional. Sirve para el salón y para cada profesional.
 */
export function WeekHoursForm({
  action,
  hidden,
  initial,
  submitLabel,
  inherit,
}: {
  action: (prev: WeekFormState, formData: FormData) => Promise<WeekFormState>;
  hidden: Record<string, string>;
  initial: WeekFormValues;
  submitLabel: string;
  /** Solo para profesionales: elegir entre el horario del salón y uno propio (RF-12). */
  inherit?: { custom: boolean; salonSummary: string };
}) {
  const t = useTranslations("hours");
  const [state, formAction, pending] = useActionState<WeekFormState, FormData>(action, {
    errors: {},
    generic: false,
    values: null,
  });
  const values = state.values ?? initial;
  const [open, setOpen] = useState(() => new Set(WEEKDAYS.filter((d) => initial[d].open)));
  const [custom, setCustom] = useState(inherit?.custom ?? true);
  const [split, setSplit] = useState(() => new Set(WEEKDAYS.filter((d) => initial[d].split)));

  const hasDayErrors = Object.keys(state.errors).length > 0;
  const summary = state.generic ? "generic" : hasDayErrors ? "review" : null;

  // Sin el reinicio automático del formulario tras la acción, para no perder lo marcado.
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => formAction(data));
  };

  const toggle = (
    setter: (fn: (s: Set<Weekday>) => Set<Weekday>) => void,
    day: Weekday,
    on: boolean,
  ) =>
    setter((current) => {
      const next = new Set(current);
      if (on) next.add(day);
      else next.delete(day);
      return next;
    });

  const timeSelect = (id: string, label: string, value: string, describedBy?: string) => (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        name={id}
        defaultValue={value}
        className="numeric"
        aria-invalid={describedBy ? true : undefined}
        aria-describedby={describedBy}
      >
        {TIME_OPTIONS.map((time) => (
          <option key={time} value={time}>
            {time}
          </option>
        ))}
      </select>
    </div>
  );

  return (
    <form action={formAction} onSubmit={onSubmit} className="stack" noValidate>
      {summary ? (
        <ErrorSummary
          title={t(`errors.${summary}`)}
          items={WEEKDAYS.flatMap((day) => {
            const error = state.errors[day];
            return error
              ? [
                  {
                    target: `start-${day}-1`,
                    message: `${t(`weekdays.${day}`)}: ${t(`errors.${error}`)}`,
                  },
                ]
              : [];
          })}
          focusKey={state}
        />
      ) : null}
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}

      {inherit ? (
        <fieldset className="phases">
          <legend>{t("inheritLegend")}</legend>
          <div className="check">
            <input
              id="custom-salon"
              name="custom"
              type="radio"
              value="salon"
              checked={!custom}
              onChange={() => setCustom(false)}
              aria-describedby="custom-salon-hint"
            />
            <label htmlFor="custom-salon">{t("inheritSalon")}</label>
          </div>
          <p id="custom-salon-hint" className="hint numeric">
            {inherit.salonSummary}
          </p>
          <div className="check">
            <input
              id="custom-own"
              name="custom"
              type="radio"
              value="own"
              checked={custom}
              onChange={() => setCustom(true)}
            />
            <label htmlFor="custom-own">{t("inheritOwn")}</label>
          </div>
        </fieldset>
      ) : null}

      <div className="week" hidden={!custom}>
        {WEEKDAYS.map((day) => {
          const v = values[day];
          const isOpen = open.has(day);
          const isSplit = split.has(day);
          const error = state.errors[day];
          const errorId = error ? `day-${day}-error` : undefined;
          return (
            <fieldset key={day} className="phases day">
              <legend>{t(`weekdays.${day}`)}</legend>
              <div className="check">
                <input
                  id={`open-${day}`}
                  name={`open-${day}`}
                  type="checkbox"
                  checked={isOpen}
                  onChange={(e) => toggle(setOpen, day, e.target.checked)}
                />
                <label htmlFor={`open-${day}`}>{t("open")}</label>
              </div>
              {isOpen ? (
                <>
                  <div className="phase">
                    {timeSelect(`start-${day}-1`, t("opens"), v.first.startsAt, errorId)}
                    {timeSelect(`end-${day}-1`, t("closes"), v.first.endsAt, errorId)}
                  </div>
                  <div className="check">
                    <input
                      id={`split-${day}`}
                      name={`split-${day}`}
                      type="checkbox"
                      checked={isSplit}
                      onChange={(e) => toggle(setSplit, day, e.target.checked)}
                    />
                    <label htmlFor={`split-${day}`}>{t("split")}</label>
                  </div>
                  {isSplit ? (
                    <div className="phase">
                      {timeSelect(
                        `start-${day}-2`,
                        t("opensAfternoon"),
                        v.second.startsAt,
                        errorId,
                      )}
                      {timeSelect(`end-${day}-2`, t("closesAfternoon"), v.second.endsAt, errorId)}
                    </div>
                  ) : null}
                  {error ? (
                    <p id={errorId} className="error field-error">
                      {t(`errors.${error}`)}
                    </p>
                  ) : null}
                </>
              ) : (
                <p className="hint">{t("closed")}</p>
              )}
            </fieldset>
          );
        })}
      </div>

      <button className="button-primary" type="submit" disabled={pending}>
        {pending ? t("saving") : submitLabel}
      </button>
    </form>
  );
}
