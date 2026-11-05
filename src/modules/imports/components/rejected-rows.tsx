"use client";
import { HelpPopover } from "@/components/ui/help-popover";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { useFinancialPrivacy } from "@/components/financial/privacy-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";
import { correctedAmount, looksLikeAmount } from "./csv-mapping";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { DateField } from "@/components/ui/date-field";

export interface RejectedRow {
  line: number;
  raw: string[];
  reason: string | null;
  date: string;
  amount: string;
  description: string;
}
type Draft = Pick<RejectedRow, "date" | "amount" | "description">;
const ready = (draft: Draft) =>
  /^\d{4}-\d{2}-\d{2}$/u.test(draft.date) &&
  correctedAmount(draft.amount) !== null &&
  draft.description.trim() !== "";

function useShownRaw() {
  const { hidden } = useFinancialPrivacy();
  return (raw: readonly string[]) =>
    raw
      .map((cell) => (hidden && looksLikeAmount(cell) ? "••••" : cell.trim()))
      .filter(Boolean)
      .join(" · ");
}

/** Corrects lines of an account batch; what was already imported is never touched. */
export function RejectedRows({
  batchId,
  rows,
}: {
  batchId: string;
  rows: RejectedRow[];
}) {
  const t = useTranslations("Imports");
  const router = useRouter();
  const { hidden } = useFinancialPrivacy();
  const rawText = useShownRaw();
  const mutation = useMutation();
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  const [outcome, setOutcome] = useState<{
    imported: number;
    left: number;
  } | null>(null);
  const draftOf = (row: RejectedRow): Draft => drafts[row.line] ?? row;
  const change = (row: RejectedRow, patch: Partial<Draft>) =>
    setDrafts((current) => ({
      ...current,
      [row.line]: { ...draftOf(row), ...patch },
    }));
  const complete = rows.filter((row) => ready(draftOf(row)));
  async function submit() {
    const data = await mutation.send(`/api/imports/${batchId}`, "PATCH", {
      corrections: complete.map((row) => {
        const draft = draftOf(row);
        return {
          line: row.line,
          date: draft.date,
          amount: draft.amount.trim(),
          description: draft.description.trim(),
        };
      }),
    });
    if (data) {
      const left: number = data.batch.counts.rejected;
      const imported = rows.length - left;
      // With nothing left this panel goes away, so the page itself carries the confirmation.
      if (left === 0)
        router.replace(`/app/imports/${batchId}?fixed=${imported}`);
      else {
        setOutcome({ imported, left });
        router.refresh();
      }
    }
  }
  return (
    <div className="flex flex-col">
      <ul className="max-h-[min(70vh,40rem)] divide-y divide-divider overflow-y-auto">
        {rows.map((row) => {
          const draft = draftOf(row);
          const id = `fix-${row.line}`;
          const amountTouched = draft.amount.trim() !== "";
          const amountBad = amountTouched && !correctedAmount(draft.amount);
          return (
            <li key={row.line} className="@container px-3.5 py-3">
              <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
                <span className="text-xs leading-4 font-medium">
                  {t("lineNumber", { number: row.line })}
                </span>
                {row.reason && (
                  <Badge tone="danger" className="whitespace-normal">
                    {t(`reason_${row.reason}` as never)}
                  </Badge>
                )}
              </div>
              <p
                className="mt-0.5 truncate text-xs leading-4 text-muted-foreground"
                title={rawText(row.raw)}
              >
                {t("rawLine", { text: rawText(row.raw) })}
              </p>
              <div className="mt-1.5 grid grid-cols-2 gap-x-2 gap-y-1.5 @lg:grid-cols-[9.5rem_8rem_minmax(0,1fr)]">
                <Field id={`${id}-date`} label={t("fieldDate")}>
                  <DateField
                    value={draft.date}
                    aria-invalid={!draft.date || undefined}
                    onChange={(event) =>
                      change(row, { date: event.currentTarget.value })
                    }
                  />
                </Field>
                <Field
                  id={`${id}-amount`}
                  label={t("fieldAmount")}
                  help={
                    <HelpPopover label={t("fieldAmount")}>
                      {t("fixAmountHint")}
                    </HelpPopover>
                  }
                >
                  <Input
                    type={hidden ? "password" : "text"}
                    autoComplete="off"
                    inputMode="text"
                    value={draft.amount}
                    placeholder="-45,90"
                    aria-invalid={!amountTouched || amountBad || undefined}
                    onChange={(event) =>
                      change(row, { amount: event.currentTarget.value })
                    }
                  />
                </Field>
                <Field
                  id={`${id}-description`}
                  label={t("fieldDescription")}
                  className="col-span-2 min-w-0 @lg:col-span-1"
                >
                  <Input
                    maxLength={160}

                    value={draft.description}
                    aria-invalid={!draft.description.trim() || undefined}
                    onChange={(event) =>
                      change(row, { description: event.currentTarget.value })
                    }
                  />
                </Field>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-col gap-2 border-t border-divider px-3.5 py-3">
        {outcome && (
          <Notice role="status">
            {t("fixOutcome", {
              imported: outcome.imported,
              left: outcome.left,
            })}
          </Notice>
        )}
        <MutationError error={mutation.error} reviewHref="/app/imports" />
        <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-2">
          <p className="text-xs leading-4 text-muted-foreground">
            {t("fixReady", { ready: complete.length, total: rows.length })}
          </p>
          <Button
            disabled={complete.length === 0 || mutation.pending}
            aria-busy={mutation.pending}
            onClick={submit}
          >
            {mutation.pending && (
              <Loader2
                aria-hidden="true"
                className="animate-spin motion-reduce:animate-none"
              />
            )}
            {t("fixSubmit", { count: complete.length })}
          </Button>
        </div>
      </div>
    </div>
  );
}

/** Card batches have no reprocessing: the lines stay for reading. */
export function RejectedRowsReadOnly({ rows }: { rows: RejectedRow[] }) {
  const t = useTranslations("Imports");
  const rawText = useShownRaw();
  return (
    <ul className="max-h-[min(70vh,40rem)] divide-y divide-divider overflow-y-auto">
      {rows.map((row) => (
        <li key={row.line} className="px-3.5 py-2.5">
          <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
            <span className="text-xs leading-4 font-medium">
              {t("lineNumber", { number: row.line })}
            </span>
            {row.reason && (
              <Badge tone="danger" className="whitespace-normal">
                {t(`reason_${row.reason}` as never)}
              </Badge>
            )}
          </div>
          <p className="mt-0.5 text-xs leading-4 text-muted-foreground [overflow-wrap:anywhere]">
            {rawText(row.raw)}
          </p>
        </li>
      ))}
    </ul>
  );
}
