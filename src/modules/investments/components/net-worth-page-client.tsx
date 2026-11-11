"use client";

import type { ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Building2, HandCoins, LineChart, Scale, Wallet } from "lucide-react";
import { useInvestmentsNetWorthQuery } from "@/lib/private-query";
import { MetricCard } from "@/components/financial/metric-card";
import { ActionButton } from "@/components/forms/action-button";
import { Badge } from "@/components/ui/badge";
import { Disclosure } from "@/components/ui/disclosure";
import { FormDialog } from "@/components/ui/form-dialog";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { Stat, StatGrid } from "@/components/ui/stat";
import { TableFrame } from "@/components/ui/table-frame";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { NetWorthItemForm } from "@/modules/investments/components/investment-forms";
import { NetWorthChart } from "@/modules/investments/components/investment-charts";
import { DecimalValue } from "@/modules/investments/components/values";
import { Money } from "@/modules/transactions/domain/ledger";

export function NetWorthPageClient({ skeleton }: { skeleton: ReactNode }) {
  const t = useTranslations("Investments");
  const extras = useTranslations("InvestmentsExtras");
  const format = useFormatter();
  const day = (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), {
      dateStyle: "medium",
      timeZone: "UTC",
    });
  const query = useInvestmentsNetWorthQuery();
  if (query.isError)
    return (
      <>
        <PageHeader
          back={{ href: "/app/investments", label: t("back") }}
          title={t("netWorthTitle")}
          description={t("netWorthIntro")}
        />
        <Notice tone="danger" role="alert">
          {extras("loadError")}{" "}
          <button
            type="button"
            className="font-medium underline underline-offset-2"
            onClick={() => void query.refetch()}
          >
            {extras("retry")}
          </button>
        </Notice>
      </>
    );
  if (!query.data) return skeleton;
  const { view, series } = query.data;
  const { result } = view;
  const today = view.date;
  const rows = [
    ["cash", result.cash, Wallet, "sky"],
    ["investments", result.investments, LineChart, "teal"],
    ["otherAssets", result.otherAssets, Building2, "amber"],
    ["liabilities", result.liabilities, HandCoins, "rose"],
  ] as const;
  const groups = [
    {
      key: "assets",
      icon: Building2,
      tone: "teal",
      items: view.items.filter((i) => i.side === "asset" && !i.archived),
    },
    {
      key: "debts",
      icon: HandCoins,
      tone: "rose",
      items: view.items.filter((i) => i.side === "liability" && !i.archived),
    },
  ] as const;
  const estimated = view.items.filter(
    (i) => !i.archived && i.debt?.nature === "estimated",
  ).length;
  return (
    <>
      <PageHeader
        back={{ href: "/app/investments", label: t("back") }}
        title={t("netWorthTitle")}
        description={t("netWorthIntro")}
        actions={
          <FormDialog
            title={t("addItem")}
            triggerLabel={t("addItem")}
            description={t("itemNote")}
            size="lg"
          >
            <NetWorthItemForm today={today} />
          </FormDialog>
        }
      />
      <section aria-label={t("netWorthTotal")}>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <MetricCard
            primary
            className="col-span-2 xl:col-span-4"
            label={t("netWorthTotal")}
            value={<MoneyValue value={result.total} />}
            icon={Scale}
          />
          {rows.map(([key, value, icon, tone]) => (
            <MetricCard
              key={key}
              label={t(`nw_${key}`)}
              value={<MoneyValue value={value} tone="auto" />}
              icon={icon}
              tone={tone}
            />
          ))}
        </div>
        <div className="mt-2 space-y-2">
          {result.limitations.map((code) => (
            <Notice key={code} tone="warning">
              {t(`nwLimit_${code}`)}
            </Notice>
          ))}
          {result.hasOverlaps && <Notice>{t("nwOverlap")}</Notice>}
        </div>
        <p className="mt-2 text-xs leading-4 text-muted-foreground">
          {t("nwCardDebt")}: <MoneyValue value={view.cardDebt} />. {t("nwNote")}
        </p>
      </section>
      <NetWorthChart points={series} />
      <div className="mt-3 grid items-start gap-3 lg:grid-cols-2">
        {groups.map((group) => (
          <Panel
            key={group.key}
            flush={group.items.length > 0}
            icon={group.icon}
            tone={group.tone}
            title={t(`group_${group.key}`)}
            description={
              group.key === "debts" && estimated > 0
                ? extras("debtsEstimatedNote", { count: estimated })
                : undefined
            }
            actions={
              group.items.length > 0 && <Badge>{group.items.length}</Badge>
            }
          >
            {group.items.length === 0 ? (
              <p className="text-[13px] text-muted-foreground">
                {t(`noItems_${group.key}`)}
              </p>
            ) : (
              <ul className="divide-y divide-divider">
                {group.items.map((item) => {
                  const debt = group.key === "debts";
                  const terms = item.debt ?? null;
                  const schedule =
                    view.debts.find((d) => d.id === item.id)?.schedule ?? [];
                  const truncated =
                    !!terms && terms.installmentsRemaining > schedule.length;
                  return (
                    <li key={item.id} className="px-4 py-2.5">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                        <p className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] leading-5 font-medium">
                          <span className="min-w-0 [overflow-wrap:anywhere]">
                            {item.name}
                          </span>
                          {terms && (
                            <Badge
                              tone={
                                terms.nature === "estimated"
                                  ? "warning"
                                  : "neutral"
                              }
                            >
                              {extras(`nature_${terms.nature}`)}
                            </Badge>
                          )}
                        </p>
                        <p className="text-[13px]">
                          {debt && (
                            <span className="text-xs text-muted-foreground">
                              {extras(
                                terms ? `balance_${terms.nature}` : "balance",
                              )}{" "}
                            </span>
                          )}
                          <span className="font-semibold">
                            <MoneyValue value={item.value} />
                          </span>
                        </p>
                      </div>
                      <p className="text-xs leading-4 text-muted-foreground">
                        {t(`item_${item.kind as "property"}`)} ·{" "}
                        {t("valuedOn", { date: day(item.valueDate) })}
                        {item.principal && (
                          <>
                            {` · ${t("principalShort")}: `}
                            <MoneyValue value={item.principal} />
                          </>
                        )}
                      </p>
                      {item.note && <p className="mt-1 text-xs">{item.note}</p>}
                      {terms ? (
                        <>
                          <StatGrid className="mt-2.5 grid-cols-2 sm:grid-cols-4">
                            <Stat label={extras("installment")}>
                              <MoneyValue value={terms.installmentAmount} />
                            </Stat>
                            <Stat
                              label={extras("remaining")}
                              hint={
                                truncated
                                  ? undefined
                                  : extras("lastInstallment") +
                                    ": " +
                                    day(schedule.at(-1)!.date)
                              }
                            >
                              <DecimalValue
                                value={String(terms.installmentsRemaining)}
                              />
                            </Stat>
                            <Stat label={extras("nextInstallment")}>
                              {day(terms.nextDue)}
                            </Stat>
                            <Stat label={extras("ratePerYear")}>
                              {terms.annualRate === null ? (
                                <span className="font-normal text-muted-foreground">
                                  {extras("rateMissing")}
                                </span>
                              ) : (
                                <>
                                  <DecimalValue value={terms.annualRate} />%
                                </>
                              )}
                            </Stat>
                          </StatGrid>
                          <Disclosure
                            summary={extras("scheduleLink")}
                            className="mt-1.5"
                          >
                            <p className="mb-2 text-xs leading-4 text-muted-foreground">
                              {extras("installmentsSum")}:{" "}
                              <MoneyValue
                                value={new Money(terms.installmentAmount)
                                  .times(terms.installmentsRemaining)
                                  .toFixed(2)}
                              />
                              . {extras("installmentsSumNote")}
                              {truncated &&
                                ` ${extras("scheduleLimited", {
                                  shown: schedule.length,
                                  total: terms.installmentsRemaining,
                                })}`}
                            </p>
                            <div className="max-h-60 overflow-y-auto">
                              <TableFrame label={extras("scheduleLink")}>
                                <table className="data-table">
                                  <caption className="sr-only">
                                    {extras("scheduleLink")} · {item.name}
                                  </caption>
                                  <thead>
                                    <tr>
                                      <th scope="col">
                                        {extras("scheduleDue")}
                                      </th>
                                      <th scope="col" className="num">
                                        {extras("scheduleAmount")}
                                      </th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {schedule.map((row) => (
                                      <tr key={row.date}>
                                        <th scope="row">{day(row.date)}</th>
                                        <td className="num">
                                          <MoneyValue value={row.amount} />
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </TableFrame>
                            </div>
                          </Disclosure>
                        </>
                      ) : (
                        debt && (
                          <p className="mt-1 text-xs leading-4 text-muted-foreground">
                            {extras("noDebtTerms")}
                          </p>
                        )
                      )}
                      <div className="mt-1.5 flex flex-wrap items-center justify-end gap-1">
                        <FormDialog
                          title={`${t("updateValue")} · ${item.name}`}
                          triggerLabel={t("updateValue")}
                          triggerVariant="ghost"
                          triggerIcon="pencil"
                          size="lg"
                        >
                          <NetWorthItemForm item={item} today={today} />
                        </FormDialog>
                        <ActionButton
                          endpoint={`/api/investments/items/${item.id}`}
                          body={{
                            action: "archive",
                            version: item.version,
                            archived: !item.archived,
                          }}
                          label={t(item.archived ? "restore" : "archive")}
                          reviewHref="/app/investments/net-worth"
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        ))}
      </div>
    </>
  );
}
