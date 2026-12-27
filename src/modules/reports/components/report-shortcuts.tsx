import Link from "next/link";
import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ChevronRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { useMonthName } from "@/lib/use-day-month";
import {
  BudgetLeft,
  BudgetLeftOf,
} from "@/modules/planning/components/budget-bar";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import type { LimitsAnswer } from "../read-models/report-screen";

function Shortcut({
  href,
  title,
  children,
}: {
  href: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <li className="min-w-0">
      <Card className="h-full">
        <Link
          href={href}
          className="group flex h-full min-h-14 items-center gap-3 rounded-xl px-4 py-2.5 transition-colors hover:bg-subtle/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 max-sm:flex-col">
            <span className="text-sm leading-5 font-semibold">{title}</span>{" "}
            <span className="flex flex-wrap gap-x-1 text-[13px] leading-5 text-muted-foreground *:whitespace-nowrap">
              {children}
            </span>
          </span>
          <ChevronRight
            aria-hidden="true"
            className="size-4 shrink-0 text-primary transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none motion-reduce:transition-none"
          />
        </Link>
      </Card>
    </li>
  );
}

/** Limits and cards in one line each: the whole answer is on their own screens, in that month. */
export function ReportShortcuts({
  limits,
  cards,
}: {
  limits: { month: string; answer: LimitsAnswer } | null;
  cards: { month: string; invoices: string | null } | null;
}) {
  const t = useTranslations("ReportsUI");
  const extras = useTranslations("PlanningExtras");
  const monthName = useMonthName();
  if (!limits && !cards) return null;
  const answer = limits?.answer;
  return (
    <ul className="mt-3 grid gap-3 lg:grid-cols-2">
      {limits && answer && (
        <Shortcut
          href={`/app/planning/budgets?month=${limits.month}`}
          title={t("limitsOf", { month: monthName(limits.month) })}
        >
          {answer.overall ? (
            <>
              <BudgetLeft
                result={answer.overall}
                className="font-semibold text-foreground"
              />{" "}
              <span>
                <BudgetLeftOf result={answer.overall} />
              </span>
            </>
          ) : answer.over > 0 || answer.alert > 0 ? (
            <span>
              {[
                answer.over > 0 &&
                  extras("budgetAlertOver", { count: answer.over }),
                answer.alert > 0 &&
                  extras("budgetAlertAttention", { count: answer.alert }),
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          ) : (
            <span>{extras("budgetsFine")}</span>
          )}
        </Shortcut>
      )}
      {cards && (
        <Shortcut
          href={`/app/cards?month=${cards.month}`}
          title={t("cardsIn", { month: monthName(cards.month) })}
        >
          <span>
            {t.rich("inInvoices", {
              amount: () => (
                <MoneyValue
                  value={cards.invoices}
                  className="font-semibold text-foreground"
                />
              ),
            })}
          </span>
        </Shortcut>
      )}
    </ul>
  );
}
