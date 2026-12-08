"use client";

import { DURATION_STEP, MAX_PHASES, PHASE_KINDS } from "@cortame/core";
import { useTranslations } from "next-intl";
import { InfoTip } from "@/components/info-tip";
import { startTransition, useActionState, useId, useState, type FormEvent } from "react";
import { ErrorSummary } from "@/components/form/error-summary";
import { Link } from "@/i18n/navigation";
import {
  saveService,
  type ServiceError,
  type ServiceField,
  type ServiceFormState,
  type ServiceFormValues,
} from "@/server/services/actions";

const EMPTY: ServiceFormValues = {
  name: "",
  category: "",
  price: "",
  priceFrom: false,
  bufferMinutes: "0",
  onlineBookable: true,
  active: true,
  phases: [{ kind: "active", durationMinutes: "30" }],
};

const BUFFER_OPTIONS = Array.from({ length: 120 / DURATION_STEP + 1 }, (_, i) => i * DURATION_STEP);

const FIELD_ERRORS: Record<ServiceField, ServiceError[]> = {
  name: ["name"],
  category: ["category"],
  price: ["price", "priceFrom"],
  phases: ["phases"],
};

interface PhaseDraft {
  id: number;
  kind: string;
  durationMinutes: string;
}

export function ServiceForm({
  salonId,
  serviceId,
  initial = EMPTY,
}: {
  salonId: string;
  serviceId?: string;
  initial?: ServiceFormValues;
}) {
  const t = useTranslations("serviceForm");
  const tCommon = useTranslations("common");
  const formId = useId();
  const [state, formAction, pending] = useActionState<ServiceFormState, FormData>(saveService, {
    errors: [],
    values: null,
  });
  const values = state.values ?? initial;

  // Las fases son controladas: el total se recalcula al escribir y se pueden añadir o quitar.
  const [nextId, setNextId] = useState(initial.phases.length);
  const [phases, setPhases] = useState<PhaseDraft[]>(() =>
    initial.phases.map((p, i) => ({ id: i, ...p })),
  );
  const [buffer, setBuffer] = useState(initial.bufferMinutes);

  const updatePhase = (id: number, patch: Partial<PhaseDraft>) =>
    setPhases((current) => current.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  const addPhase = () => {
    setPhases((current) => [...current, { id: nextId, kind: "active", durationMinutes: "15" }]);
    setNextId((n) => n + 1);
  };
  const removePhase = (id: number) => setPhases((current) => current.filter((p) => p.id !== id));

  const minutes = (value: string) => {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? n : 0;
  };
  // Lo que ve el cliente; el margen de limpieza va aparte (RF-13).
  const total = phases.reduce((sum, p) => sum + minutes(p.durationMinutes), 0);
  const bufferTotal = minutes(buffer);

  const fieldError = (field: ServiceField) =>
    FIELD_ERRORS[field].find((e) => state.errors.includes(e));
  const summary = state.errors.includes("generic")
    ? "generic"
    : state.errors.length > 0
      ? "review"
      : null;
  const describedBy = (field: ServiceField, hint?: string) =>
    [hint, fieldError(field) ? `${field}-error` : undefined].filter(Boolean).join(" ") || undefined;
  const errorFor = (field: ServiceField) => {
    const error = fieldError(field);
    return error ? (
      <p id={`${field}-error`} className="error field-error">
        {t(`errors.${error}`)}
      </p>
    ) : null;
  };

  // React reinicia el formulario tras una acción enviada con `action`, y las fases
  // controladas quedarían a la vista con otro valor que el del estado. Enviando la acción
  // a mano no hay reinicio y se conserva todo lo escrito. `action` sigue para el envío sin JS.
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => formAction(data));
  };

  return (
    <form action={formAction} onSubmit={onSubmit} className="stack" noValidate>
      {summary ? (
        <ErrorSummary
          title={t(`errors.${summary}`)}
          items={(Object.keys(FIELD_ERRORS) as ServiceField[]).flatMap((field) => {
            const error = fieldError(field);
            if (!error) return [];
            // Las fases son un grupo: el enlace lleva a la duración de la primera.
            const target =
              field === "phases" && phases[0] ? `${formId}-duration-${phases[0].id}` : field;
            return [{ target, message: t(`errors.${error}`) }];
          })}
          focusKey={state}
        />
      ) : null}
      <input type="hidden" name="salonId" value={salonId} />
      {serviceId ? <input type="hidden" name="serviceId" value={serviceId} /> : null}

      <div className="field">
        <label htmlFor="name">{t("name")}</label>
        <input
          id="name"
          name="name"
          type="text"
          required
          maxLength={80}
          defaultValue={values.name}
          aria-invalid={fieldError("name") ? true : undefined}
          aria-describedby={describedBy("name")}
        />
        {errorFor("name")}
      </div>

      <div className="field">
        <label htmlFor="category">{t("category")}</label>
        <input
          id="category"
          name="category"
          type="text"
          maxLength={40}
          defaultValue={values.category}
          aria-invalid={fieldError("category") ? true : undefined}
          aria-describedby={describedBy("category")}
        />
        {errorFor("category")}
      </div>

      <div className="field">
        <InfoTip label={tCommon("moreInfo")} text={t("priceHint")}>
          <label htmlFor="price">{t("price")}</label>
        </InfoTip>
        <input
          id="price"
          name="price"
          type="text"
          inputMode="decimal"
          maxLength={10}
          dir="ltr"
          defaultValue={values.price}
          aria-invalid={fieldError("price") ? true : undefined}
          aria-describedby={describedBy("price")}
        />
        {errorFor("price")}
      </div>

      <div className="check">
        <input id="priceFrom" name="priceFrom" type="checkbox" defaultChecked={values.priceFrom} />
        <label htmlFor="priceFrom">{t("priceFrom")}</label>
      </div>

      <fieldset
        className="phases"
        aria-describedby={["phases-hint", fieldError("phases") ? "phases-error" : null]
          .filter(Boolean)
          .join(" ")}
      >
        <legend>{t("phases")}</legend>
        <p id="phases-hint" className="hint">
          {t("phasesHint")}
        </p>
        <ol className="phase-list">
          {phases.map((phase, index) => {
            const n = index + 1;
            const kindId = `${formId}-kind-${phase.id}`;
            const durationId = `${formId}-duration-${phase.id}`;
            return (
              <li key={phase.id} className="phase">
                <div className="field">
                  <label htmlFor={kindId}>{t("phaseKind", { n })}</label>
                  <select
                    id={kindId}
                    name="phaseKind"
                    value={phase.kind}
                    onChange={(e) => updatePhase(phase.id, { kind: e.target.value })}
                  >
                    {PHASE_KINDS.map((kind) => (
                      <option key={kind} value={kind}>
                        {t(`kinds.${kind}`)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor={durationId}>{t("phaseDuration", { n })}</label>
                  <input
                    id={durationId}
                    name="phaseDuration"
                    type="number"
                    inputMode="numeric"
                    min={5}
                    max={480}
                    step={DURATION_STEP}
                    value={phase.durationMinutes}
                    onChange={(e) => updatePhase(phase.id, { durationMinutes: e.target.value })}
                  />
                </div>
                {phases.length > 1 ? (
                  <button
                    className="button-secondary"
                    type="button"
                    onClick={() => removePhase(phase.id)}
                  >
                    {t("removePhase", { n })}
                  </button>
                ) : null}
              </li>
            );
          })}
        </ol>
        {phases.length < MAX_PHASES ? (
          <button className="button-secondary" type="button" onClick={addPhase}>
            {t("addPhase")}
          </button>
        ) : null}
        {errorFor("phases")}
      </fieldset>

      <div className="field">
        <label htmlFor="bufferMinutes">{t("buffer")}</label>
        <select
          id="bufferMinutes"
          name="bufferMinutes"
          value={buffer}
          onChange={(e) => setBuffer(e.target.value)}
        >
          {BUFFER_OPTIONS.map((m) => (
            <option key={m} value={String(m)}>
              {t("minutes", { minutes: m })}
            </option>
          ))}
        </select>
      </div>

      <p className="numeric" aria-live="polite">
        {bufferTotal > 0
          ? t("totalWithBuffer", { minutes: total, buffer: bufferTotal })
          : t("total", { minutes: total })}
      </p>

      <div className="check">
        <input
          id="onlineBookable"
          name="onlineBookable"
          type="checkbox"
          defaultChecked={values.onlineBookable}
        />
        <label htmlFor="onlineBookable">{t("onlineBookable")}</label>
      </div>

      <div className="check">
        <input id="active" name="active" type="checkbox" defaultChecked={values.active} />
        <label htmlFor="active">{t("active")}</label>
      </div>

      <button className="button-primary" type="submit" disabled={pending}>
        {pending ? t("saving") : t("submit")}
      </button>
      <p>
        <Link className="link-block" href={`/panel/salones/${salonId}/servicios`}>
          {t("cancel")}
        </Link>
      </p>
    </form>
  );
}
