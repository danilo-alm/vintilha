"use client";
import Link from "next/link";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useId, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Anchor, AnchorFigure } from "@/components/financial/anchor";
import { StateDot } from "@/components/financial/state-dot";
import { TrailChart } from "@/components/financial/trail-chart";
import { formatMoney } from "@/lib/format-money";
import { useDayMonth } from "@/lib/use-day-month";
import { usePhone } from "@/lib/use-phone";
import { cn } from "@/lib/utils";
import { useTrailDetail } from "@/modules/balances/components/trail-detail";
import type { TrailStep } from "@/modules/balances/read-models/trail";
import { useInvoiceTitle } from "@/modules/cards/components/invoice-title";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import type { FreeLine } from "../read-models/planning";
import { trailMarks, useTrailAxis } from "./trail-marks";

const areas = {
  invoice: "/app/cards",
  bill: "/app/planning/agenda",
  // Several, in more than one account: the ones to come are the first of the list.
  pending: "/app/transactions?period=all",
  reserved: "/app/planning/goals",
} as const;

export interface FreeHeroView {
  amount: string;
  balance: string;
  until: string;
  perDay: string | null;
  days: number;
  nextIncome: { name: string; date: string; amount: string } | null;
  lines: readonly FreeLine[];
}

/** What is free until the next income, the trail that leads there and the account that closes. */
export function FreeHero({
  free,
  trail,
  from,
  income,
}: {
  free: FreeHeroView;
  trail: readonly TrailStep[];
  from: string;
  income: { date: string; name: string } | null;
}) {
  const t = useTranslations("Home");
  const planning = useTranslations("Planning");
  const plans = useTranslations("Plans");
  const common = useTranslations("Common");
  const invoice = useInvoiceTitle();
  const day = useDayMonth();
  const axis = useTrailAxis();
  const detail = useTrailDetail();
  const locale = useLocale();
  const phone = usePhone();
  const sumId = useId();
  const [opened, setOpened] = useState(false);
  const money = (value: string) => formatMoney(value, locale, "BRL");
  const format = useFormatter();
  const longDay = format.dateTime(new Date(`${free.until}T12:00:00Z`), {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
  const nameOf = (line: FreeLine) =>
    line.count > 1
      ? t(`due_${line.kind as "invoice"}`, { count: line.count })
      : line.kind === "invoice"
        ? invoice(line.institutionId)
        : line.kind === "reserved"
          ? t("reserved")
          : (line.name ?? t("due_pending", { count: 1 }));
  const label = (line: FreeLine) =>
    line.date
      ? t("nameOn", { name: nameOf(line), date: day(line.date) })
      : nameOf(line);
  const hrefOf = (line: FreeLine) =>
    line.kind === "invoice" && line.refId
      ? `/app/cards/${line.refId}`
      : line.kind === "pending" && line.refId
        ? `/app/accounts/${line.refId}`
        : areas[line.kind];
  const parts = [
    {
      key: "balance",
      state: "done" as const,
      label: t("dailyAccounts"),
      value: free.balance,
      href: "/app/accounts",
      sign: null,
    },
    ...free.lines.map((line) => ({
      key: line.key,
      state: "plan" as const,
      label: label(line),
      value: line.amount,
      href: hrefOf(line),
      sign: "minus" as const,
    })),
  ];
  const short = income && income.name.length <= 18 ? income.name : t("income");
  return (
    <Anchor bodyClassName="sm:px-6 sm:pt-6 sm:pb-5.5">
      <div className="grid gap-x-7 gap-y-3.5 lg:grid-cols-[19rem_minmax(0,1fr)] lg:items-center">
        <AnchorFigure
          label={planning("freeUntil", { date: longDay })}
          value={<MoneyValue value={free.amount} tone="auto" />}
          aside={
            free.perDay !== null &&
            planning.rich("freePerDay", {
              days: free.days,
              amount: () => <MoneyValue value={free.perDay} />,
            })
          }
          help={
            <>
              {planning("freeNote")}{" "}
              {free.nextIncome
                ? planning.rich("freeNext", {
                    name: free.nextIncome.name,
                    date: day(free.nextIncome.date),
                    amount: () => (
                      <MoneyValue value={free.nextIncome!.amount} />
                    ),
                  })
                : planning("freeNoIncome")}
            </>
          }
        >
          {free.perDay === null && (
            <p className="mt-1 text-[15px] leading-5 text-danger">
              {planning("freeNegative")}{" "}
              <Link
                href="/app/planning/projection"
                className="font-medium text-primary hover:underline"
              >
                {planning("freeProjection")}
              </Link>
            </p>
          )}
        </AnchorFigure>
        <TrailChart
          zero
          height={214}
          phoneHeight={176}
          label={t("trailLabel", { date: day(free.until) })}
          points={trailMarks(trail, {
            today: { label: t("today"), note: money(free.balance) },
            income: income && { date: income.date, label: short },
            detail: (step) => detail(step),
          })}
          axis={axis(
            from,
            free.until,
            trail.find((step) => step.kind === "expected")?.date,
          )}
        />
      </div>
      {phone && (
        <button
          type="button"
          aria-expanded={opened}
          aria-controls={sumId}
          onClick={() => setOpened((now) => !now)}
          className="-mx-2 mt-1 -mb-2 flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-primary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
          {plans("howItGets")}
          <ChevronDown
            aria-hidden="true"
            className={cn(
              "size-4 transition-transform",
              opened && "rotate-180",
            )}
          />
        </button>
      )}
      {/* The same sum: on a phone, one line each and after a touch; one line in all where it fits. */}
      <dl
        id={sumId}
        hidden={phone && !opened}
        className="mt-3 sm:mt-4.5 lg:flex lg:flex-wrap lg:items-end lg:justify-between lg:gap-x-6 lg:gap-y-3 lg:border-t lg:border-divider lg:pt-4"
      >
        {parts.map((part) => (
          <div
            key={part.key}
            className="relative -mx-2 flex min-h-11 items-center gap-2.5 rounded-lg px-2 transition-colors hover:bg-subtle has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-ring lg:flex-col lg:items-start lg:gap-0.5 lg:py-1"
          >
            <dt className="flex min-w-0 flex-1 items-center gap-2.5 text-[15px] leading-5 lg:text-[13px] lg:text-muted-foreground">
              <StateDot state={part.state} className="lg:hidden" />
              <Link
                href={part.href}
                className="min-w-0 after:absolute after:inset-0 focus-visible:outline-none"
              >
                {part.label}
              </Link>
            </dt>
            <dd className="flex shrink-0 items-center text-[15px] leading-6 font-semibold lg:gap-1.5 lg:text-[17px]">
              {part.sign && (
                <span className="lg:font-normal lg:text-muted-foreground">
                  <span aria-hidden="true">{"\u2212"}</span>
                  <span className="sr-only">{common("sum_minus")} </span>
                </span>
              )}
              <MoneyValue
                value={part.value}
                tone={part.sign ? undefined : "auto"}
              />
              <ChevronRight
                aria-hidden="true"
                className="ms-1 size-3.5 text-muted-foreground lg:hidden"
              />
            </dd>
          </div>
        ))}
        <div className="flex items-baseline justify-between gap-3 border-t-2 border-foreground pt-2.5 lg:flex-col lg:items-start lg:gap-0.5 lg:border-0 lg:py-1 lg:pt-1">
          <dt className="text-[15px] leading-5 font-semibold lg:text-[13px] lg:font-normal lg:text-muted-foreground">
            <span className="lg:hidden">{t("free")}</span>
            <span className="hidden lg:inline">
              {t("freeUntilShort", { date: day(free.until) })}
            </span>
          </dt>
          <dd className="text-[17px] leading-6 font-semibold">
            <span className="hidden font-normal text-muted-foreground lg:inline">
              <span aria-hidden="true">= </span>
            </span>
            <MoneyValue value={free.amount} tone="auto" />
          </dd>
        </div>
      </dl>
    </Anchor>
  );
}
