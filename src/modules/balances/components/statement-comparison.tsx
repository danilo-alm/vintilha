"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import type { BalanceSummary } from "../domain/balance";

/**
 * The bank's figure next to the calculated one. Neither replaces the other: the difference is shown
 * so it can be explained, and the next step is conciliating the account.
 */
export function StatementComparison({
  accountId,
  summary,
  openReconciliationId,
  canReconcile = true,
}: {
  accountId: string;
  summary: Pick<BalanceSummary, "statement" | "currency">;
  openReconciliationId?: string;
  /** False without movements to check, or while the account is archived. */
  canReconcile?: boolean;
}) {
  const t = useTranslations("AccountsExtras");
  const common = useTranslations("Common");
  const format = useFormatter();
  const { statement, currency } = summary;
  const matches = statement?.result === "matches";
  if (!statement && !canReconcile) return null;
  const action = canReconcile && (
    <Button
      asChild
      variant={statement?.difference && !matches ? "default" : "soft"}
      className="mt-3 w-full"
    >
      <Link
        href={
          openReconciliationId
            ? `/app/reconciliation/${openReconciliationId}`
            : `/app/reconciliation?accountId=${accountId}`
        }
      >
        {t(openReconciliationId ? "continueReconcile" : "reconcile")}
      </Link>
    </Button>
  );
  if (!statement)
    return (
      <Panel title={t("withBank")} note={t("statementEmpty")}>
        {action}
      </Panel>
    );
  const { amount, difference, date, calculated, result } = statement;
  return (
    <Panel
      title={t("withBank")}
      note={t("checkedOn", {
        date: format.dateTime(new Date(`${date}T12:00:00Z`), {
          day: "numeric",
          month: "long",
          timeZone: "UTC",
        }),
      })}
    >
      <dl className="text-[15px] leading-5">
        <div className="flex min-h-9 items-center justify-between gap-3">
          <dt className="text-muted-foreground">{t("bankShows")}</dt>
          <dd className="font-medium">
            <MoneyValue value={amount} currency={currency} />
          </dd>
        </div>
        {calculated !== null && (
          <div className="flex min-h-9 items-center justify-between gap-3">
            <dt className="text-muted-foreground">{t("vintilhaCalculates")}</dt>
            <dd className="font-medium">
              <span aria-hidden="true">{"\u2212"}</span>
              <span className="sr-only">{common("sum_minus")} </span>
              <MoneyValue value={calculated} currency={currency} />
            </dd>
          </div>
        )}
        <div className="mt-1 flex min-h-11 items-center justify-between gap-3 border-t-2 border-foreground">
          <dt className="font-semibold">{t("toExplain")}</dt>
          {matches ? (
            <dd>
              <Badge tone="success">{t("statementMatches")}</Badge>
            </dd>
          ) : (
            <dd className="text-[17px] font-semibold text-warning">
              <MoneyValue value={difference} currency={currency} />
            </dd>
          )}
        </div>
      </dl>
      {!matches && (
        <p className="text-sm leading-5 text-muted-foreground">
          {difference === null
            ? t("statementNoCalculation")
            : t(result === "above" ? "statementMore" : "statementLess")}
        </p>
      )}
      {action}
    </Panel>
  );
}
