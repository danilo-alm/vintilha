"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { BalanceIcon } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { HelpPopover } from "@/components/ui/help-popover";
import { Stat, StatGrid } from "@/components/ui/stat";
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
  const format = useFormatter();
  const { statement, currency } = summary;
  const action = canReconcile && (
    <Button asChild variant="soft" size="sm">
      <Link
        href={
          openReconciliationId
            ? `/app/reconciliation/${openReconciliationId}`
            : `/app/reconciliation?accountId=${accountId}`
        }
      >
        <BalanceIcon aria-hidden="true" />
        {t(openReconciliationId ? "continueReconcile" : "reconcile")}
      </Link>
    </Button>
  );
  if (!statement && !canReconcile) return null;
  if (!statement)
    return (
      <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
        <h2 className="flex items-center gap-1 text-sm leading-5 font-semibold">
          {t("statementShort")}
          <HelpPopover label={t("statementShort")}>
            {t("statementEmpty")}
          </HelpPopover>
        </h2>
        {action}
      </Card>
    );
  const { amount, difference, date, calculated, result } = statement;
  const matches = result === "matches";
  return (
    <Card className="p-4" role="group" aria-labelledby="statement-heading">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 id="statement-heading" className="text-sm leading-5 font-semibold">
          {t("statementTitle")}
        </h2>
        <p className="text-xs leading-4 text-muted-foreground">
          {t("statementOn", {
            date: format.dateTime(new Date(`${date}T12:00:00Z`), {
              dateStyle: "medium",
              timeZone: "UTC",
            }),
          })}
        </p>
      </div>
      <StatGrid className="mt-3 grid-cols-2">
        <Stat label={t("statementBank")}>
          <MoneyValue
            className="whitespace-normal!"
            value={amount}
            currency={currency}
          />
        </Stat>
        <Stat label={t("statementCalculated")}>
          <MoneyValue
            className="whitespace-normal!"
            value={calculated}
            currency={currency}
          />
        </Stat>
      </StatGrid>
      <div className="mt-3 border-t border-divider pt-3">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <p className="text-xs leading-4 text-muted-foreground">
            {t("statementDifference")}
          </p>
          {matches ? (
            <Badge tone="success">{t("statementMatches")}</Badge>
          ) : (
            <p
              className={
                difference === null
                  ? "text-sm font-semibold"
                  : "text-sm font-semibold text-warning"
              }
            >
              <MoneyValue
                className="whitespace-normal!"
                value={difference}
                currency={currency}
              />
            </p>
          )}
        </div>
        {!matches && (
          <p className="mt-1 text-xs leading-4 text-muted-foreground">
            {difference === null
              ? t("statementNoCalculation")
              : t(result === "above" ? "statementMore" : "statementLess")}
          </p>
        )}
      </div>
      {action && <div className="mt-3 flex justify-end">{action}</div>}
    </Card>
  );
}
