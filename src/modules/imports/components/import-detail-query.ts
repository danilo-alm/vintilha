"use client";

import { useQuery } from "@tanstack/react-query";
import { PrivateQueryError } from "@/lib/private-query";
import type {
  ImportBatch,
  ImportRow,
  ImportRowStatus,
} from "@/modules/transactions/domain/ledger";
import type { RejectedRow } from "./rejected-rows";

type ImportLine = Pick<
  ImportRow,
  "line" | "date" | "amount" | "description" | "payee" | "recordId" | "status"
>;
type BatchCounts = Record<ImportRowStatus, number>;

export type ImportDetailQueryResult = {
  batch: Pick<
    ImportBatch,
    "id" | "target" | "format" | "fileName" | "recordedAt"
  > & {
    counts: BatchCounts;
    lines: ImportLine[];
    lineCount: number;
    rejected: RejectedRow[];
    status: "imported" | "duplicate" | "skipped";
    fixed: number;
    cycle: string | null;
  };
  target: {
    id: string;
    nickname: string;
    currency: string;
    institutionId: string | null;
  } | null;
  lineLimit: number;
};

export class ImportDetailQueryError extends PrivateQueryError {
  constructor(status: number, code: string | null) {
    super(status, code);
  }
}

export const importDetailQueryKey = (
  id: string,
  status: string | undefined,
  fixed: string | undefined,
) => ["private", "imports", "detail", id, status ?? "", fixed ?? ""] as const;

async function loadImportDetail(
  id: string,
  status: string | undefined,
  fixed: string | undefined,
) {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (fixed) params.set("fixed", fixed);
  const query = params.toString();
  const response = await fetch(
    `/api/imports/${encodeURIComponent(id)}/page${query ? `?${query}` : ""}`,
    { credentials: "same-origin", cache: "no-store" },
  );
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ImportDetailQueryError(
      response.status,
      typeof body?.error === "string" ? body.error : null,
    );
  }
  return response.json() as Promise<ImportDetailQueryResult>;
}

export function useImportDetailQuery(
  id: string,
  status: string | undefined,
  fixed: string | undefined,
) {
  return useQuery({
    queryKey: importDetailQueryKey(id, status, fixed),
    queryFn: () => loadImportDetail(id, status, fixed),
    enabled: Boolean(id),
  });
}
