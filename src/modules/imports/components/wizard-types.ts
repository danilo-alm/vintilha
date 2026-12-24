import type { Imports } from "../application/imports";
import type { TargetKind } from "../read-models/csv-mapping";

/** One place a file can go, already resolved on the server with its institution's identity. */
export interface Destination {
  id: string;
  label: string;
  hint: string;
  currency: string;
  logo?: string;
  accent?: string;
  secondaryAccent?: string;
  /** Cards only: the invoice open today (YYYY-MM). */
  currentCycle?: string;
}
export interface WizardInitial {
  kind: TargetKind;
  ids: Partial<Record<TargetKind, string>>;
  cycle: string | null;
}
export interface LoadedFile {
  key: string;
  name: string;
  size: number;
  format: "csv" | "ofx";
  encoding: "utf-8" | "windows-1252";
  content: string;
}
export type LedgerPreview = Awaited<ReturnType<Imports["preview"]>>;
export type OperationsResult = Awaited<ReturnType<Imports["importOperations"]>>;
export type CommittedBatch = Awaited<ReturnType<Imports["commit"]>>;
