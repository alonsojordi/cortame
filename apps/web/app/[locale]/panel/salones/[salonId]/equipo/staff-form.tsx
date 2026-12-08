"use client";

import { EXTRA_MINUTES_OPTIONS, STAFF_COLOR_COUNT } from "@cortame/core";
import { useTranslations } from "next-intl";
import { startTransition, useActionState, useState, type FormEvent } from "react";
import { Link } from "@/i18n/navigation";
import { ErrorSummary } from "@/components/form/error-summary";
import { saveStaff, type StaffFormState, type StaffFormValues } from "@/server/staff/actions";

const COLOR_NAMES = [
  "colors.0",
  "colors.1",
  "colors.2",
  "colors.3",
  "colors.4",
  "colors.5",
] as const;

export function StaffForm({
  salonId,
  staffId,
  services,
  initial,
}: {
  salonId: string;
  staffId?: string;
  services: { id: string; name: string }[];
  initial: StaffFormValues;
}) {
  const t = useTranslations("staffForm");
  const [state, formAction, pending] = useActionState<StaffFormState, FormData>(saveStaff, {
    errors: [],
    values: null,
  });
  const values = state.values ?? initial;
  // Qué servicios están marcados: el ajuste de tiempo solo se muestra para esos.
  const [checked, setChecked] = useState<Set<string>>(() => new Set(Object.keys(initial.services)));

  const nameError = state.errors.includes("name");
  const summary =
    state.errors.find((e) => e === "limit" || e === "generic") ??
    (state.errors.length > 0 ? "review" : null);

  // Sin el reinicio automático del formulario tras la acción, para no perder lo marcado.
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => formAction(data));
  };

  const toggle = (id: string, on: boolean) =>
    setChecked((current) => {
      const next = new Set(current);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const extraLabel = (minutes: number) =>
    minutes === 0
      ? t("extraSame")
      : minutes > 0
        ? t("extraMore", { minutes })
        : t("extraLess", { minutes: -minutes });

  return (
    <form action={formAction} onSubmit={onSubmit} className="stack" noValidate>
      {summary ? (
        <ErrorSummary
          title={t(`errors.${summary}`)}
          items={nameError ? [{ target: "name", message: t("errors.name") }] : []}
          focusKey={state}
        />
      ) : null}
      <input type="hidden" name="salonId" value={salonId} />
      {staffId ? <input type="hidden" name="staffId" value={staffId} /> : null}

      <div className="field">
        <label htmlFor="name">{t("name")}</label>
        <input
          id="name"
          name="name"
          type="text"
          autoComplete="off"
          required
          maxLength={60}
          defaultValue={values.name}
          aria-invalid={nameError ? true : undefined}
          aria-describedby={nameError ? "name-error" : undefined}
        />
        {nameError ? (
          <p id="name-error" className="error field-error">
            {t("errors.name")}
          </p>
        ) : null}
      </div>

      <div className="check">
        <input id="active" name="active" type="checkbox" defaultChecked={values.active} />
        <label htmlFor="active">{t("active")}</label>
      </div>

      <fieldset className="color-choice">
        <legend>{t("color")}</legend>
        <ul className="color-list">
          {Array.from({ length: STAFF_COLOR_COUNT }, (_, i) => (
            <li key={i} className={`prof-${i}`}>
              <label htmlFor={`color-${i}`}>
                <input
                  id={`color-${i}`}
                  name="color"
                  type="radio"
                  value={String(i)}
                  defaultChecked={values.color === String(i)}
                />
                <span className="staff-dot" aria-hidden="true" />
                {t(COLOR_NAMES[i] ?? "colors.0")}
              </label>
            </li>
          ))}
        </ul>
      </fieldset>

      <fieldset className="phases" aria-describedby="services-hint">
        <legend>{t("services")}</legend>
        <p id="services-hint" className="hint">
          {services.length > 0 ? t("servicesHint") : t("noServices")}
        </p>
        {services.length > 0 ? (
          <ul className="phase-list">
            {services.map((service) => {
              const isChecked = checked.has(service.id);
              return (
                <li key={service.id} className="phase">
                  <div className="check">
                    <input
                      id={`service-${service.id}`}
                      name="service"
                      type="checkbox"
                      value={service.id}
                      checked={isChecked}
                      onChange={(e) => toggle(service.id, e.target.checked)}
                    />
                    <label htmlFor={`service-${service.id}`}>{service.name}</label>
                  </div>
                  {isChecked ? (
                    <div className="field">
                      <label htmlFor={`extra-${service.id}`}>
                        {t("extra", { name: service.name })}
                      </label>
                      <select
                        id={`extra-${service.id}`}
                        name={`extra-${service.id}`}
                        defaultValue={values.services[service.id] ?? "0"}
                      >
                        {EXTRA_MINUTES_OPTIONS.map((m) => (
                          <option key={m} value={String(m)}>
                            {extraLabel(m)}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : null}
      </fieldset>

      <button className="button-primary" type="submit" disabled={pending}>
        {pending ? t("saving") : t("submit")}
      </button>
      <p>
        <Link className="link-block" href={`/panel/salones/${salonId}/equipo`}>
          {t("cancel")}
        </Link>
      </p>
    </form>
  );
}
