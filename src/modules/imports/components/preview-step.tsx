"use client";
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import type { Tone } from "@/components/ui/icon-tile";
import { cn } from "@/lib/utils";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { Checkbox } from "@/components/ui/checkbox";

export type RowState = "new" | "duplicate" | "possibleDuplicate" | "rejected";
export interface PreviewRow {
  line: number;
  state: RowState;
  title: string;
  date: string | null;
  amount: string | null;
  detail?: ReactNode;
  payee?: string;
  reason: string | null;
  ruleName?: string | null;
  match?: { id: string; date: string; description: string } | null;
  beforeReference?: boolean;
}
type Filter = "all" | RowState | "beforeReference";
const stateTone: Record<RowState, Tone> = {
  new: "success",
  possibleDuplicate: "warning",
  duplicate: "neutral",
  rejected: "danger",
};

export function PreviewStep({
  rows,
  totalLines,
  counts,
  currency,
  chosen,
  onToggle,
  notices,
  aside,
}: {
  rows: readonly PreviewRow[];
  totalLines: number;
  counts: Partial<Record<Filter, number>>;
  currency: string;
  chosen: ReadonlySet<number>;
  onToggle: (line: number, on: boolean) => void;
  notices: ReactNode;
  aside?: ReactNode;
}) {
  const t = useTranslations("Imports");
  const format = useFormatter();
  const [filter, setFilter] = useState<Filter>(
    (counts.possibleDuplicate ?? 0) > 0 ? "possibleDuplicate" : "all",
  );
  const day = (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), {
      dateStyle: "medium",
      timeZone: "UTC",
    });
  const tiles: { key: Filter; count: number }[] = [
    { key: "all", count: totalLines },
    ...(
      [
        "new",
        "possibleDuplicate",
        "duplicate",
        "rejected",
        "beforeReference",
      ] as const
    )
      .filter((key) => counts[key] !== undefined)
      .map((key) => ({ key, count: counts[key]! })),
  ];
  const shown = rows.filter((row) =>
    filter === "all"
      ? true
      : filter === "beforeReference"
        ? row.beforeReference
        : row.state === filter,
  );
  const tileTone: Partial<Record<Filter, string>> = {
    new: "text-success",
    possibleDuplicate: "text-warning",
    rejected: "text-danger",
    beforeReference: "text-info",
  };
  return (
    <div className="grid gap-4 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-3">
        <div
          role="group"
          aria-label={t("previewFilter")}
          className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-1"
        >
          {tiles.map(({ key, count }) => (
            <button
              key={key}
              type="button"
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
              className="flex min-h-11 min-w-0 items-center justify-between gap-2 rounded-lg border border-divider bg-card px-2.5 py-1.5 text-start transition-colors hover:border-primary aria-pressed:border-primary aria-pressed:bg-primary-soft pointer-fine:min-h-9"
            >
              <span className="min-w-0 text-xs leading-4 text-muted-foreground">
                {t(`tile_${key}`)}
              </span>
              <span
                className={cn(
                  "text-sm font-semibold tabular-nums",
                  count > 0 ? tileTone[key] : "text-muted-foreground",
                )}
              >
                {format.number(count)}
              </span>
            </button>
          ))}
        </div>
        {aside}
      </div>
      <div className="flex min-w-0 flex-col gap-2.5">
        {notices}
        {totalLines > rows.length && (
          <p className="text-xs leading-4 text-muted-foreground">
            {t("previewCapped", { shown: rows.length, total: totalLines })}
          </p>
        )}
        <div
          role="region"
          tabIndex={0}
          aria-label={t("previewList")}
          className="max-h-[min(62vh,34rem)] overflow-y-auto rounded-lg border border-divider"
        >
          {shown.length === 0 ? (
            <p className="px-3.5 py-6 text-center text-[13px] text-muted-foreground">
              {t("previewFilterEmpty")}
            </p>
          ) : (
            <ul className="divide-y divide-divider">
              {shown.map((row) => (
                <li key={row.line} className="px-3 py-2.5">
                  <div className="flex min-w-0 items-start justify-between gap-3">
                    <p className="min-w-0 text-[13px] leading-5 font-medium [overflow-wrap:anywhere]">
                      {row.title}
                    </p>
                    {row.amount !== null && (
                      <span className="shrink-0 text-[13px] leading-5 font-semibold">
                        <MoneyValue
                          value={row.amount}
                          currency={currency}
                          tone="auto"
                        />
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-xs leading-4 text-muted-foreground">
                    <Badge tone={stateTone[row.state]}>
                      {t(`state_${row.state}`)}
                    </Badge>
                    {row.beforeReference && (
                      <Badge tone="info">{t("state_beforeReference")}</Badge>
                    )}
                    {row.date && <span>{day(row.date)}</span>}
                    <span>{t("lineNumber", { number: row.line })}</span>
                    {row.payee && (
                      <span className="[overflow-wrap:anywhere]">
                        {row.payee}
                      </span>
                    )}
                  </div>
                  {row.detail && (
                    <div className="mt-0.5 text-xs leading-4 text-muted-foreground">
                      {row.detail}
                    </div>
                  )}
                  {row.ruleName && (
                    <p className="mt-0.5 text-xs leading-4 text-muted-foreground">
                      {t("ruleApplied", { name: row.ruleName })}
                    </p>
                  )}
                  {row.state === "rejected" && row.reason && (
                    <p className="mt-0.5 text-xs leading-4 text-danger">
                      {t(`reason_${row.reason}` as never)}
                    </p>
                  )}
                  {row.state === "possibleDuplicate" && row.match && (
                    <div className="mt-1.5 rounded-md bg-warning-soft px-2.5 py-1.5 text-xs leading-4">
                      <p>
                        {t("matchNote", {
                          description: row.match.description,
                          date: day(row.match.date),
                        })}{" "}
                        <Link
                          href={`/app/transactions/${row.match.id}`}
                          target="_blank"
                          rel="noopener"
                          className="font-medium text-primary hover:underline"
                        >
                          {t("matchOpen")}
                        </Link>
                      </p>
                      <Checkbox
                        className="mt-1 w-fit"
                        checked={chosen.has(row.line)}
                        onChange={(event) =>
                          onToggle(row.line, event.currentTarget.checked)
                        }
                        label={t("importAnyway")}
                      />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
