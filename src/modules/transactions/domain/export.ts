import type { EntryView, Evidence, Label } from "./ledger";

function cell(value: string, numeric = false) {
  // Quoting alone does not prevent spreadsheet formula evaluation.
  const safe =
    !numeric && (/^[\t\r\n]/u.test(value) || /^[\s\uFEFF]*[=+\-@]/u.test(value))
      ? `'${value}`
      : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

/** Tabular movement export, not a full backup or an import format. */
export function movementCsv({
  entries,
  movements,
  labels,
  accounts,
  filters,
  generatedAt,
}: {
  entries: EntryView[];
  movements: Evidence[];
  labels: Label[];
  accounts: ReadonlyMap<string, string>;
  filters: Record<string, unknown>;
  generatedAt: string;
}) {
  const header = [
    "schema_version",
    "entry_id",
    "entry_version",
    "account_id",
    "account_name",
    "movement_date",
    "kind",
    "status",
    "signed_amount",
    "currency",
    "description",
    "payee",
    "notes",
    "category",
    "tags_json",
    "origin",
    "coverage",
    "filters_json",
    "generated_at",
  ];
  const names = new Map(labels.map((label) => [label.id, label.name]));
  const rows = entries.flatMap((entry) =>
    movements
      .filter((leg) => leg.entryId === entry.id)
      .map((leg) =>
        [
          "vintilha-movements-v1",
          entry.id,
          String(entry.version),
          leg.accountId,
          accounts.get(leg.accountId) ?? "",
          leg.date,
          entry.kind,
          entry.status,
          // The file keeps each movement's own value and currency; nothing is converted here.
          leg.originalAmount ?? leg.amount,
          leg.currency ?? entry.currency,
          entry.description,
          entry.payee,
          entry.notes,
          entry.splits?.length
            ? [
                ...new Set(
                  entry.splits.map(
                    (part) => names.get(part.categoryId ?? "") ?? "",
                  ),
                ),
              ]
                .filter(Boolean)
                .join("; ")
            : (names.get(entry.categoryId ?? "") ?? ""),
          JSON.stringify(entry.tagIds.map((id) => names.get(id) ?? id)),
          entry.origin.type,
          "partial-synthetic",
          JSON.stringify(filters),
          generatedAt,
        ]
          .map((value, index) => cell(value, index === 8))
          .join(","),
      ),
  );
  return `\uFEFF${[header.map((value) => cell(value)).join(","), ...rows].join("\r\n")}\r\n`;
}
