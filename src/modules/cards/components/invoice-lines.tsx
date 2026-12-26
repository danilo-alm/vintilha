"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { StateSteps } from "@/components/financial/state-dot";
import { useFinancialPrivacy } from "@/components/financial/privacy-provider";
import { todayInBrazil } from "@/lib/brazil-date";
import { useGradualList } from "@/lib/use-gradual-list";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { LabelIcon } from "@/modules/transactions/components/label-icon";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import {
  defaultLabelIcon,
  type LabelIconKey,
} from "@/modules/transactions/domain/label-icon";
import type { InvoiceLine } from "../read-models/invoice-page";

type Category = {
  id: string;
  name: string;
  type: "category" | "tag";
  icon: LabelIconKey | null;
};

const lineHref = (cardId: string, line: InvoiceLine, cycle?: string) =>
  line.obligation
    ? `#obligation-${line.chargeId}`
    : `/app/cards/${cardId}/charges/${line.chargeId}${cycle ? `?invoice=${cycle}` : ""}`;

const linkClass =
  "text-[15px] leading-5 font-medium [overflow-wrap:anywhere] transition-colors group-hover/line:text-primary after:absolute after:inset-0 after:ring-primary after:ring-inset focus-visible:outline-none focus-visible:after:ring-2";

/** What was bought, by day, the day written once in the margin, as in the list of movements. */
export function PurchaseLines({
  cardId,
  cycle,
  month,
  lines,
  categories,
}: {
  cardId: string;
  cycle?: string;
  /** The month already named above: its days show the weekday, and the others show their month. */
  month?: string;
  lines: readonly InvoiceLine[];
  categories: readonly Category[];
}) {
  const t = useTranslations("Cards");
  const extras = useTranslations("CardsExtras");
  const ledger = useTranslations("LedgerFlow");
  const x = useTranslations("LedgerExtras");
  const format = useFormatter();
  const { hidden } = useFinancialPrivacy();
  const today = todayInBrazil();
  const { shown, left, show, setButton } = useGradualList(
    lines,
    `card-${cardId}-${cycle ?? "all"}-${lines[0]?.key}`,
  );
  const part = (date: string, options: Record<string, string>) =>
    format.dateTime(new Date(`${date}T12:00:00Z`), {
      ...options,
      timeZone: "UTC",
    });
  return (
    <>
      <ol className="@container">
        {shown.map((line, index) => {
          const opens = shown[index - 1]?.date !== line.date || !index;
          const category = categories.find(({ id }) => id === line.categoryId);
          const missing = line.kind === "purchase" && !category;
          const icon = category
            ? (category.icon ?? defaultLabelIcon(category.type))
            : missing
              ? ("uncategorized" as const)
              : ("finance" as const);
          const kind = line.kind !== "purchase" && t(`kind_${line.kind}`);
          const name = line.description || t(`kind_${line.kind}`);
          const classification =
            category?.name ??
            (missing ? ledger("uncategorized") : kind || null);
          const credit = !line.value.startsWith("-");
          const notes = [
            line.merchant && line.merchant !== name && line.merchant,
            kind && kind !== name && kind,
            line.obligation && extras("notConsumption"),
            line.of > 1 &&
              !line.obligation &&
              (line.whole
                ? t("inInstallments", { of: line.of })
                : t("installmentOf", { number: line.number, of: line.of })),
          ].filter(Boolean);
          return (
            <li
              key={line.key}
              className={cn(
                "group/line relative flex min-w-0 border-divider transition-colors hover:bg-subtle/60",
                index > 0 && opens && "border-t",
              )}
            >
              <span className="w-11.5 shrink-0 py-2 max-[22.4rem]:w-9 @min-[40rem]:w-27">
                {line.date && (
                  <time
                    dateTime={line.date}
                    className={cn("block", !opens && "sr-only")}
                  >
                    <span className="block text-xl leading-6 font-semibold tabular-nums">
                      {Number(line.date.slice(8))}
                    </span>
                    <span className="block text-[13px] leading-4 text-muted-foreground">
                      {line.date.slice(0, 7) === month ? (
                        <>
                          <span className="hidden @min-[40rem]:inline">
                            {part(line.date, { weekday: "long" }).replace(
                              "-feira",
                              "",
                            )}
                          </span>
                          <span className="@min-[40rem]:hidden">
                            {part(line.date, { weekday: "short" }).replace(
                              ".",
                              "",
                            )}
                          </span>
                        </>
                      ) : (
                        `${part(line.date, { month: "short" }).replace(".", "")}${line.date.slice(0, 4) !== (month ?? today).slice(0, 4) ? ` ${line.date.slice(2, 4)}` : ""}`
                      )}
                    </span>
                  </time>
                )}
              </span>
              <div
                className={cn(
                  "flex min-h-13 min-w-0 flex-1 items-center gap-x-3 border-divider py-2",
                  index > 0 && !opens && "border-t",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex w-5 shrink-0 justify-center [&_svg]:size-5 max-[22.4rem]:hidden @min-[40rem]:hidden",
                    missing && "text-warning",
                  )}
                >
                  <LabelIcon icon={icon} />
                </span>
                <div className="min-w-0 flex-1">
                  <Link
                    href={lineHref(cardId, line, cycle)}
                    className={cn("line-clamp-2", linkClass)}
                  >
                    {name}
                  </Link>
                  <p className="text-[13px] leading-[1.125rem] text-muted-foreground empty:hidden">
                    {notes.join(", ")}
                    {missing && (
                      <span className="font-medium text-warning @min-[40rem]:hidden">
                        {notes.length > 0 && ", "}
                        {classification}
                      </span>
                    )}
                  </p>
                </div>
                <p
                  className={cn(
                    "hidden w-52 shrink-0 items-center gap-2 text-sm leading-[1.1875rem] text-muted-foreground @min-[40rem]:flex",
                    missing && "font-medium text-warning",
                  )}
                >
                  {classification && (
                    <>
                      <span aria-hidden="true" className="text-foreground">
                        <LabelIcon icon={icon} />
                      </span>
                      <span className="min-w-0">{classification}</span>
                    </>
                  )}
                </p>
                <p
                  className={cn(
                    "shrink-0 text-end @min-[40rem]:min-w-23 text-[15px] leading-5 font-semibold",
                    credit && !hidden && "text-success",
                  )}
                >
                  <MoneyValue value={line.value} signed />
                </p>
              </div>
            </li>
          );
        })}
      </ol>
      {left > 0 && (
        <div className="mt-2 flex justify-center">
          <Button ref={setButton} variant="text" onClick={show}>
            {x("showMore", { count: left })}
          </Button>
        </div>
      )}
    </>
  );
}

/** Older purchases that are still being paid: which installment this one is, and how many remain. */
export function InstallmentLines({
  cardId,
  cycle,
  lines,
}: {
  cardId: string;
  cycle: string;
  lines: readonly InvoiceLine[];
}) {
  const t = useTranslations("Cards");
  const extras = useTranslations("CardsExtras");
  return (
    <ul>
      {lines.map((line) => {
        const name = line.description || t(`kind_${line.kind}`);
        return (
          <li
            key={line.key}
            className="group/line relative border-b border-divider py-2.5 transition-colors last:border-0 hover:bg-subtle/60"
          >
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <Link
                  href={lineHref(cardId, line, cycle)}
                  className={linkClass}
                >
                  {name}
                </Link>
                <p className="text-[13px] leading-[1.125rem] text-muted-foreground">
                  {[
                    t("installmentOf", { number: line.number, of: line.of }),
                    line.merchant && line.merchant !== name && line.merchant,
                    line.isolated &&
                      (line.linked ? extras("linkedTag") : t("isolatedTag")),
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </p>
              </div>
              <p className="shrink-0 text-end text-[15px] leading-5 font-semibold">
                <MoneyValue value={line.value} signed />
              </p>
            </div>
            <div className="mt-2 mb-0.5">
              <StateSteps current={line.number} count={line.of} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
