"use client";

import { useState } from "react";
import { filtersQuery } from "@/modules/transactions/presentation/filters-query";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { Anchor, AnchorFigure, Breakdown } from "@/components/financial/anchor";
import { ShareBar } from "@/components/financial/share-bar";
import type { Ledger } from "../application/ledger";
import { flowShares } from "../domain/shares";
import { cn } from "@/lib/utils";
import { usePeriod } from "@/lib/use-day-month";
import { MoneyValue } from "./money-value";

const nameOf = { income: "income", expense: "expenseTotal" } as const;
const isZero = (value: string | undefined) =>
  value === undefined || /^-?0+(\.0+)?$/.test(value);

/** What came in, what went out and what was left; what is not a result stays apart from it. */
export function LedgerSummary({
  result,
}: {
  result: Pick<Awaited<ReturnType<Ledger["query"]>>, "totals" | "filters">;
}) {
  const t = useTranslations("LedgerFlow");
  const [outsideOpen, setOutsideOpen] = useState(false);
  const period = usePeriod();
  const { from, to } = result.filters;
  const covered =
    from && to
      ? period.range(from, to)
      : from
        ? t("periodFrom", { date: period.day(from) })
        : to
          ? t("periodTo", { date: period.day(to) })
          : t("periodAll");
  const params = filtersQuery(result.filters);
  const shares = flowShares(result.totals);
  const evidence = (metric: string) => {
    const query = new URLSearchParams(params);
    query.set("metric", metric);
    return `/app/transactions/evidence?${query}`;
  };
  const outside = (
    ["transferIn", "transferOut", "cardPayment", "cashMovement"] as const
  ).filter((key) => !isZero(result.totals?.[key]));
  return (
    <section aria-label={t("summary")}>
      <Anchor
        bodyClassName={
          outside.length ? "grid gap-x-10 gap-y-4 lg:grid-cols-2" : undefined
        }
      >
        <AnchorFigure
          label={t("resultPeriod", { period: covered })}
          value={
            <Link
              href={evidence("result")}
              className="rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-ring"
            >
              <span className="sr-only">
                {t("evidenceOf", { label: t("result") })}{" "}
              </span>
              <MoneyValue value={result.totals?.result ?? null} />
            </Link>
          }
          help={
            <>
              {t("cardExpenseNote")}{" "}
              <Link
                href="/app/cards"
                className="font-medium text-primary hover:underline"
              >
                {t("cardExpenseLink")}
              </Link>
            </>
          }
        >
          <dl className="mt-2 flex flex-wrap gap-x-4 lg:block lg:space-y-1">
            {(["income", "expense"] as const).map((key) => (
              <div
                key={key}
                className="relative -mx-2 flex min-w-fit flex-1 basis-[40%] flex-wrap items-baseline justify-between gap-x-3 rounded-lg px-2 py-1.5 text-[13px] leading-5 transition-colors hover:bg-subtle has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-ring"
              >
                <dt>
                  <Link
                    href={evidence(key)}
                    aria-label={t("evidenceOf", { label: t(nameOf[key]) })}
                    className="after:absolute after:inset-0 focus-visible:outline-none"
                  >
                    {t(nameOf[key])}
                  </Link>
                </dt>
                <dd className="text-base leading-6 font-semibold">
                  <MoneyValue value={result.totals?.[key] ?? null} />
                </dd>
                <ShareBar
                  className="mt-1"
                  parts={[
                    {
                      key,
                      share: shares?.[key] ?? 0,
                      fill: key === "income" ? "2" : "expense",
                    },
                  ]}
                />
              </div>
            ))}
          </dl>
        </AnchorFigure>
        {outside.length > 0 && (
          <div className="border-t border-divider pt-3 lg:border-s lg:border-t-0 lg:ps-10 lg:pt-0">
            <h3 className="text-[13px] leading-6 font-medium text-muted-foreground">
              <button
                type="button"
                aria-expanded={outsideOpen}
                aria-controls="ledger-outside"
                onClick={() => setOutsideOpen(!outsideOpen)}
                className="-my-2 flex min-h-11 w-full items-center justify-between gap-2 lg:hidden"
              >
                {t("outsideResult")}
                <ChevronDown
                  aria-hidden="true"
                  className={cn(
                    "size-4 shrink-0 transition-transform",
                    outsideOpen && "rotate-180",
                  )}
                />
              </button>
              <span className="max-lg:hidden">{t("outsideResult")}</span>
            </h3>
            <div
              id="ledger-outside"
              className={outsideOpen ? undefined : "max-lg:hidden"}
            >
              <Breakdown
                items={outside.map((key) => ({
                  key,
                  label: (
                    <>
                      <span aria-hidden="true">{t(key)}</span>
                      <span className="sr-only">
                        {t("evidenceOf", { label: t(key) })}
                      </span>
                    </>
                  ),
                  value: <MoneyValue value={result.totals![key]} />,
                  href: evidence(key),
                }))}
              />
            </div>
          </div>
        )}
      </Anchor>
    </section>
  );
}
