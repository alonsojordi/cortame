import type { ImportErrorCode, ImportField, ImportKind, ImportMapping } from "@cortame/core";

/** Tipos compartidos entre las acciones del servidor y la pantalla (sin código de servidor). */

export type ImportProblem =
  | "invalid"
  | "forbidden"
  | "too_big"
  | "too_many_rows"
  | "empty"
  | "unterminated_quote"
  | "missing_mapping"
  | "error";

export type ImportFailure = { ok: false; problem: ImportProblem; fields?: ImportField[] };

export interface ImportFileInfo {
  ok: true;
  header: string[];
  rows: number;
  suggested: ImportMapping;
}

export interface ImportPreview {
  ok: true;
  kind: ImportKind;
  /** Clientes o citas que se crearían. */
  toCreate: number;
  newClients: number;
  existingClients: number;
  duplicatesInFile: number;
  errors: { row: number; code: ImportErrorCode }[];
}

export type ImportConflictCode = "overlap" | "past" | "service" | "invalid";

export interface ImportDone {
  ok: true;
  kind: ImportKind;
  clientsCreated: number;
  appointmentsCreated: number;
  conflicts: { row: number; code: ImportConflictCode }[];
  errors: { row: number; code: ImportErrorCode }[];
}
