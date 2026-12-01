"use client";

import {
  IMPORT_FIELDS,
  IMPORT_MAX_BYTES,
  IMPORT_MAX_ROWS,
  requiredImportFields,
  toCsv,
  type ImportErrorCode,
  type ImportField,
  type ImportKind,
} from "@cortame/core";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { ErrorSummary } from "@/components/form/error-summary";
import { inspectImport, previewImport, runImport } from "@/server/import/actions";
import type {
  ImportConflictCode,
  ImportDone,
  ImportFailure,
  ImportFileInfo,
  ImportPreview,
  ImportProblem,
} from "@/server/import/types";

interface Option {
  id: string;
  name: string;
}

type Reason = ImportErrorCode | ImportConflictCode;

type Choice = Partial<Record<ImportField, string>>;

/** Cuántos errores se muestran en pantalla; el informe descargable lleva todos. */
const SHOWN = 10;

/**
 * Importar clientes o citas futuras desde un CSV (RF-63), en tres pasos: elegir el archivo, ver
 * dónde está cada dato y revisar la vista previa antes de importar. El archivo se lee en el
 * navegador solo para enviarlo al servidor, que lo valida todo de nuevo. Nada se guarda hasta
 * pulsar «Importar ahora».
 */
export function ImportWizard({
  salonId,
  services,
  staff,
}: {
  salonId: string;
  services: Option[];
  staff: Option[];
}) {
  const t = useTranslations("importPage");
  const router = useRouter();
  const id = useId();
  const [pending, startTransition] = useTransition();
  const [kind, setKind] = useState<ImportKind>("clients");
  const [text, setText] = useState<string | null>(null);
  const [info, setInfo] = useState<ImportFileInfo | null>(null);
  const [choice, setChoice] = useState<Choice>({});
  const [defaultService, setDefaultService] = useState("");
  const [defaultStaff, setDefaultStaff] = useState("");
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [done, setDone] = useState<ImportDone | null>(null);
  const [problem, setProblem] = useState<{ code: ImportProblem; fields?: ImportField[] } | null>(
    null,
  );

  const fail = (result: ImportFailure) =>
    setProblem({ code: result.problem, ...(result.fields ? { fields: result.fields } : {}) });

  const reset = () => {
    setInfo(null);
    setPreview(null);
    setDone(null);
    setProblem(null);
  };

  const inspect = (nextKind: ImportKind, nextText: string) => {
    reset();
    startTransition(async () => {
      const result = await inspectImport({ salonId, kind: nextKind, text: nextText });
      if (!result.ok) return fail(result);
      setInfo(result);
      const next: Choice = {};
      for (const field of IMPORT_FIELDS[nextKind]) {
        const index = result.suggested[field];
        next[field] = index === null || index === undefined ? "" : String(index);
      }
      setChoice(next);
    });
  };

  const onFile = async (file: File | undefined) => {
    reset();
    setText(null);
    if (!file) return;
    if (file.size > IMPORT_MAX_BYTES) return setProblem({ code: "too_big" });
    const content = await file.text();
    setText(content);
    inspect(kind, content);
  };

  const onKind = (next: ImportKind) => {
    setKind(next);
    if (text !== null) inspect(next, text);
    else reset();
  };

  const request = () => ({
    salonId,
    kind,
    text: text ?? "",
    mapping: Object.fromEntries(
      IMPORT_FIELDS[kind].map((field) => [field, choice[field] ? Number(choice[field]) : null]),
    ),
    defaultServiceId: kind === "appointments" && defaultService ? defaultService : null,
    defaultStaffId: kind === "appointments" && defaultStaff ? defaultStaff : null,
  });

  const onPreview = () => {
    setPreview(null);
    setProblem(null);
    startTransition(async () => {
      const result = await previewImport(request());
      if (!result.ok) return fail(result);
      setPreview(result);
    });
  };

  const onImport = () => {
    setProblem(null);
    startTransition(async () => {
      const result = await runImport(request());
      if (!result.ok) return fail(result);
      setDone(result);
      setPreview(null);
      router.refresh();
    });
  };

  const reason = (code: Reason) => t(`reasons.${code}`);

  /** Informe descargable: solo el número de fila y el problema, sin datos de los clientes. */
  const downloadReport = (rows: { row: number; code: Reason }[]) => {
    const csv = toCsv(
      [t("reportRow"), t("reportProblem")],
      [...rows].sort((a, b) => a.row - b.row).map((r) => [r.row, reason(r.code)]),
    );
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "informe-importacion.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const required = requiredImportFields(kind);
  const mappedAll = required.every((field) => Boolean(choice[field]));
  const needsService = kind === "appointments" && !choice.service && !defaultService;
  const needsStaff = kind === "appointments" && !choice.staff && !defaultStaff;
  const canPreview = info !== null && mappedAll && !needsService && !needsStaff && !pending;

  const problemText = (): string => {
    if (!problem) return "";
    if (problem.code === "missing_mapping") {
      const names = (problem.fields ?? []).map((f) => t(`fields.${f}`)).join(", ");
      return t("problems.missing_mapping", { fields: names });
    }
    if (problem.code === "too_many_rows") {
      return t("problems.too_many_rows", { max: IMPORT_MAX_ROWS });
    }
    return t(`problems.${problem.code}`);
  };

  const errorList = (rows: { row: number; code: Reason }[]) => (
    <>
      <ul>
        {rows.slice(0, SHOWN).map((e) => (
          <li key={`${e.row}-${e.code}`}>
            {t("errorRow", { row: e.row, reason: reason(e.code) })}
          </li>
        ))}
      </ul>
      {rows.length > SHOWN ? (
        <p className="hint">{t("errorsMore", { count: rows.length - SHOWN })}</p>
      ) : null}
      <p>
        <button type="button" className="button-secondary" onClick={() => downloadReport(rows)}>
          {t("reportButton")}
        </button>
      </p>
    </>
  );

  return (
    <div className="stack">
      {problem ? <ErrorSummary title={problemText()} items={[]} focusKey={problem} /> : null}

      <section className="stack" aria-labelledby={`${id}-s1`}>
        <h2 id={`${id}-s1`}>{t("step1Title")}</h2>
        <fieldset className="phases">
          <legend>{t("kindLabel")}</legend>
          {(["clients", "appointments"] as const).map((value) => (
            <div key={value}>
              <div className="check">
                <input
                  id={`${id}-kind-${value}`}
                  type="radio"
                  name={`${id}-kind`}
                  value={value}
                  checked={kind === value}
                  onChange={() => onKind(value)}
                  aria-describedby={`${id}-kind-${value}-hint`}
                />
                <label htmlFor={`${id}-kind-${value}`}>{t(`kind.${value}`)}</label>
              </div>
              <p className="hint" id={`${id}-kind-${value}-hint`}>
                {t(`kindHint.${value}`)}
              </p>
            </div>
          ))}
        </fieldset>
        <p>
          <a
            className="button-secondary"
            href={`/plantillas/${kind === "clients" ? "plantilla-clientes" : "plantilla-citas"}.csv`}
            download
          >
            {t(`template.${kind}`)}
          </a>
        </p>
        <div className="field">
          <label htmlFor={`${id}-file`}>{t("fileLabel")}</label>
          <p className="hint" id={`${id}-file-hint`}>
            {t("fileHint", { rows: IMPORT_MAX_ROWS })}
          </p>
          <input
            id={`${id}-file`}
            type="file"
            accept=".csv,text/csv,text/plain"
            aria-describedby={`${id}-file-hint`}
            onChange={(event) => void onFile(event.target.files?.[0])}
          />
        </div>
        <p className="hint" role="status">
          {pending && !info ? t("reading") : info ? t("fileRead", { rows: info.rows }) : ""}
        </p>
      </section>

      {info ? (
        <section className="stack" aria-labelledby={`${id}-s2`}>
          <h2 id={`${id}-s2`}>{t("step2Title")}</h2>
          <p className="hint">{t("mapIntro")}</p>
          {IMPORT_FIELDS[kind].map((field) => (
            <div className="field" key={field}>
              <label htmlFor={`${id}-map-${field}`}>
                {t(`fields.${field}`)}
                {required.includes(field) ? ` (${t("required")})` : ""}
              </label>
              <select
                id={`${id}-map-${field}`}
                value={choice[field] ?? ""}
                onChange={(event) => {
                  setChoice({ ...choice, [field]: event.target.value });
                  setPreview(null);
                }}
              >
                <option value="">{t("noColumn")}</option>
                {info.header.map((name, index) => (
                  // La posición identifica la columna: puede haber dos con el mismo título.
                  <option key={index} value={String(index)}>
                    {index + 1}: {name}
                  </option>
                ))}
              </select>
            </div>
          ))}
          {kind === "appointments" ? (
            <>
              <p className="hint">{t("defaultsHint")}</p>
              <div className="field">
                <label htmlFor={`${id}-svc`}>{t("defaultService")}</label>
                <select
                  id={`${id}-svc`}
                  value={defaultService}
                  onChange={(event) => {
                    setDefaultService(event.target.value);
                    setPreview(null);
                  }}
                >
                  <option value="">{t("defaultNone")}</option>
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor={`${id}-staff`}>{t("defaultStaff")}</label>
                <select
                  id={`${id}-staff`}
                  value={defaultStaff}
                  onChange={(event) => {
                    setDefaultStaff(event.target.value);
                    setPreview(null);
                  }}
                >
                  <option value="">{t("defaultNone")}</option>
                  {staff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </>
          ) : null}
          <p>
            <button
              type="button"
              className="button-primary"
              disabled={!canPreview}
              onClick={onPreview}
            >
              {pending && !preview ? t("working") : t("previewButton")}
            </button>
          </p>
        </section>
      ) : null}

      {preview ? (
        <section className="stack" aria-labelledby={`${id}-s3`}>
          <h2 id={`${id}-s3`}>{t("step3Title")}</h2>
          <div role="status" className="stack">
            <p>
              <strong>
                {t(preview.kind === "clients" ? "previewClients" : "previewAppointments", {
                  count: preview.toCreate,
                })}
              </strong>
            </p>
            {preview.kind === "appointments" ? (
              <p>{t("previewNewClients", { count: preview.newClients })}</p>
            ) : null}
            {preview.existingClients > 0 ? (
              <p>{t("previewExisting", { count: preview.existingClients })}</p>
            ) : null}
            {preview.duplicatesInFile > 0 ? (
              <p>{t("previewDuplicates", { count: preview.duplicatesInFile })}</p>
            ) : null}
          </div>
          {preview.errors.length > 0 ? (
            <div className="notice" role="note">
              <p>
                <strong>{t("previewErrors", { count: preview.errors.length })}</strong>
              </p>
              {errorList(preview.errors)}
            </div>
          ) : null}
          {preview.toCreate === 0 ? (
            <p className="error">{t("nothingToImport")}</p>
          ) : (
            <>
              <p className="hint">{t("confirmHint")}</p>
              <p>
                <button
                  type="button"
                  className="button-primary"
                  disabled={pending}
                  onClick={onImport}
                >
                  {pending ? t("importing") : t("importButton")}
                </button>
              </p>
            </>
          )}
        </section>
      ) : null}

      {done ? (
        <section className="stack" aria-labelledby={`${id}-done`}>
          <h2 id={`${id}-done`}>{t("doneTitle")}</h2>
          <div role="status" className="stack">
            <p>
              <strong>
                {done.kind === "clients"
                  ? t("doneClients", { count: done.clientsCreated })
                  : t("doneAppointments", {
                      count: done.appointmentsCreated,
                      clients: done.clientsCreated,
                    })}
              </strong>
            </p>
          </div>
          {done.conflicts.length > 0 ? (
            <div className="notice" role="note">
              <p>
                <strong>{t("conflictsTitle", { count: done.conflicts.length })}</strong>
              </p>
              {errorList(done.conflicts)}
            </div>
          ) : null}
          {done.errors.length > 0 ? (
            <div className="notice" role="note">
              <p>
                <strong>{t("previewErrors", { count: done.errors.length })}</strong>
              </p>
              {errorList(done.errors)}
            </div>
          ) : null}
          <p className="hint">{t("undoHint")}</p>
        </section>
      ) : null}
    </div>
  );
}
