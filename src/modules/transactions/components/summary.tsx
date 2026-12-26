"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ChevronRight } from "lucide-react";
import { Anchor } from "@/components/financial/anchor";
import { useFinancialPrivacy } from "@/components/financial/privacy-provider";
import { ShareBar } from "@/components/financial/share-bar";
import { CardsIcon } from "@/components/icons";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { filtersQuery } from "@/modules/transactions/presentation/filters-query";
import type { Ledger } from "../application/ledger";
import { uncategorizedCategory } from "../contracts/validation";
import type { Label, Metric } from "../domain/ledger";
import { defaultLabelIcon } from "../domain/label-icon";
import { shareOfLargest } from "../domain/shares";
import { LabelIcon } from "./label-icon";
import { MoneyValue } from "./money-value";

type Result = Pick<
  Awaited<ReturnType<Ledger["query"]>>,
  "totals" | "filters" | "charts"
>;
const isZero = (value: string | undefined) =>
  value === undefined || /^-?0+(\.0+)?$/.test(value);
const taken = (value: string) => (isZero(value) ? value : `-${value}`);

const evidenceHref = (filters: Result["filters"], metric: Metric) => {
  const query = filtersQuery(filters);
  query.set("metric", metric);
  return `/app/transactions/evidence?${query}`;
};

const rowClass =
  "relative -mx-2 flex min-h-11 items-center gap-2.5 rounded-lg px-2 transition-colors hover:bg-subtle has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-ring";

/** A name and its value, leading to the records behind it. */
function Row({
  href,
  label,
  name,
  strong = false,
  className,
  children,
}: {
  href: string;
  label: string;
  /** What the link says to a screen reader. */
  name: string;
  strong?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn(rowClass, className)}>
      <dt className={cn("min-w-0 flex-1 leading-5", strong && "font-semibold")}>
        <Link
          href={href}
          aria-label={name}
          className="after:absolute after:inset-0 focus-visible:outline-none"
        >
          {label}
        </Link>
      </dt>
      <dd className="flex shrink-0 items-center gap-2.5 text-end">
        {children}
        <ChevronRight
          aria-hidden="true"
          className="size-3.5 shrink-0 text-muted-foreground"
        />
      </dd>
    </div>
  );
}

/** What came in, what went out and what was left. Purchases on the cards are said apart. */
export function LedgerSummary({
  result,
  onCards,
  className,
}: {
  result: Result;
  /** Bought on the cards in the same month; null when the filters leave them out. */
  onCards: string | null;
  className?: string;
}) {
  const t = useTranslations("LedgerFlow");
  const l = useTranslations("Ledger");
  const { hidden } = useFinancialPrivacy();
  const { totals, filters } = result;
  const evidence = (metric: Metric, name: string) => ({
    href: evidenceHref(filters, metric),
    name: t("evidenceOf", { label: name }),
  });
  return (
    <section aria-label={t("summary")} className={className}>
      <Anchor bodyClassName="py-2.5 sm:px-5 sm:py-3">
        <dl className="text-[15px]">
          <Row {...evidence("income", t("income"))} label={l("in")}>
            <MoneyValue
              value={totals?.income ?? null}
              signed
              className={cn(
                "text-base font-semibold",
                !hidden && !isZero(totals?.income) && "text-success",
              )}
            />
          </Row>
          <Row {...evidence("expense", t("expenseTotal"))} label={l("out")}>
            <MoneyValue
              value={totals ? taken(totals.expense) : null}
              className="text-base font-semibold"
            />
          </Row>
        </dl>
        {/* A list of its own, because only the pair may stand between a list and its terms. */}
        <dl className="mt-0.5 border-t-2 border-foreground pt-1 text-[15px]">
          <Row {...evidence("result", t("result"))} label={l("result")} strong>
            <span data-anchor-value="">
              <MoneyValue
                value={totals?.result ?? null}
                className="text-xl leading-7 font-semibold"
              />
            </span>
          </Row>
        </dl>
        {onCards !== null && !isZero(onCards) && (
          <Link
            href="/app/cards"
            className="mt-2 mb-1.5 flex min-h-11 items-center gap-2.5 rounded-lg bg-subtle px-3 py-2.5 text-sm leading-5 transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <CardsIcon aria-hidden="true" className="size-5 shrink-0" />
            <span className="min-w-0 flex-1">
              {l.rich("onCards", {
                amount: () => <MoneyValue value={onCards} />,
              })}
            </span>
            <ChevronRight aria-hidden="true" className="size-3.5 shrink-0" />
          </Link>
        )}
      </Anchor>
    </section>
  );
}

/** What moved the accounts without being earned or spent, and how much they changed in all. */
export function LedgerOutside({
  result,
  className,
}: {
  result: Result;
  className?: string;
}) {
  const t = useTranslations("LedgerFlow");
  const l = useTranslations("Ledger");
  const { totals, filters } = result;
  if (!totals) return null;
  const lines = (["cardPayment", "transferOut", "transferIn"] as const).filter(
    (key) => !isZero(totals[key]),
  );
  if (!lines.length) return null;
  return (
    <section aria-label={t("outsideResult")} className={className}>
      <Card className="px-4 py-4 sm:px-5">
        <h2 className="text-[13px] leading-[1.125rem] text-muted-foreground">
          {l("outside")}
        </h2>
        <dl className="mt-0.5 text-sm">
          {lines.map((key) => (
            <Row
              key={key}
              href={evidenceHref(filters, key)}
              name={t("evidenceOf", { label: t(key) })}
              label={l(key)}
            >
              <MoneyValue
                value={key === "transferIn" ? totals[key] : taken(totals[key])}
                signed
                className="font-medium text-muted-foreground"
              />
            </Row>
          ))}
          <div className="mt-1 border-t border-divider pt-0.5">
            <Row
              href={evidenceHref(filters, "cashMovement")}
              name={t("evidenceOf", { label: t("cashMovement") })}
              label={l("cashMovement")}
              strong
            >
              <MoneyValue
                value={totals.cashMovement}
                signed
                className="text-[15px] font-semibold"
              />
            </Row>
          </div>
        </dl>
      </Card>
    </section>
  );
}

/** Rows of a ranking beside the list; the charts and the reports have the rest. */
const shown = 6;

/** Where the money of the accounts went; each category narrows the list to it. */
export function LedgerCategories({
  result,
  labels,
  hrefOf,
  className,
}: {
  result: Result;
  labels: readonly Label[];
  hrefOf: (categoryId: string) => string;
  className?: string;
}) {
  const t = useTranslations("LedgerFlow");
  const l = useTranslations("Ledger");
  const categories = result.charts.categories.slice(0, shown);
  if (categories.length < 2) return null;
  const share = shareOfLargest(categories);
  return (
    <section className={className}>
      <Card className="px-4 py-4.5 sm:px-5">
        <h2 className="text-base leading-6 font-semibold">{l("byCategory")}</h2>
        <ul className="mt-1.5">
          {categories.map(({ categoryId, name, amount }) => {
            const label = labels.find(({ id }) => id === categoryId);
            return (
              <li key={categoryId ?? ""}>
                <Link
                  href={hrefOf(categoryId ?? uncategorizedCategory)}
                  className="-mx-2 block min-h-11 rounded-lg px-2 py-1.5 transition-colors hover:bg-subtle/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                >
                  <span className="flex items-center gap-2 text-sm leading-5">
                    <LabelIcon
                      icon={
                        label
                          ? (label.icon ?? defaultLabelIcon(label.type))
                          : "uncategorized"
                      }
                    />
                    <span className="min-w-0 flex-1">
                      {name ?? t("uncategorized")}
                    </span>
                    <MoneyValue
                      value={amount}
                      className="shrink-0 font-medium"
                    />
                  </span>
                  <ShareBar
                    size="sm"
                    className="mt-1"
                    parts={[
                      { key: "out", share: share(amount), fill: "trail" },
                    ]}
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      </Card>
    </section>
  );
}
