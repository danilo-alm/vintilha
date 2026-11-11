"use client";

import type { ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { usePlanningPageQuery } from "@/lib/private-query";
import { Archive, Mails } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { EmptyState } from "@/components/ui/empty-state";
import { IconTile } from "@/components/ui/icon-tile";
import { Meter } from "@/components/ui/meter";
import { MonthSwitcher } from "@/components/ui/month-switcher";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Stat, StatGrid } from "@/components/ui/stat";
import { BudgetMethodNav } from "@/modules/planning/components/budget-method-nav";
import {
  EnvelopeActions,
  NewEnvelope,
  RestoreEnvelope,
} from "@/modules/planning/components/envelope-editor";
import { PlanningTabs } from "@/modules/planning/components/planning-tabs";
import type { envelopeMonth } from "@/modules/planning/domain/budget";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { Money } from "@/modules/transactions/domain/ledger";

export function EnvelopesPageClient({
  input,
  skeleton,
}: {
  input: { month?: string };
  skeleton: ReactNode;
}) {
  const t = useTranslations("Planning");
  const x = useTranslations("PlanningExtras");
  const format = useFormatter();
  const monthName = (value: string) =>
    format.dateTime(new Date(`${value}-15T12:00:00Z`), {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  const query = new URLSearchParams();
  if (typeof input.month === "string") query.set("month", input.month);
  const result = usePlanningPageQuery("envelopes", query.toString());
  if (result.isError)
    return (
      <>
        <PageHeader title={t("tab_budgets")} />
        <Notice tone="danger" role="alert">
          {x("loadError")}{" "}
          <button
            type="button"
            className="font-medium underline underline-offset-2"
            onClick={() => void result.refetch()}
          >
            {x("retry")}
          </button>
        </Notice>
      </>
    );
  if (!result.data) return skeleton;
  const view = result.data;
  const categories = view.categories.map((c) => ({ id: c.id, name: c.name }));
  const categoryName = (id: string) =>
    categories.find((c) => c.id === id)?.name ?? "";
  const monthLabel = monthName(view.month);
  const sum = (pick: (r: ReturnType<typeof envelopeMonth>) => string) =>
    view.items
      .reduce((total, { result }) => total.plus(pick(result)), new Money(0))
      .toFixed(2);
  const negative = new Money(view.toAssign).isNegative();
  return (
    <>
      <PageHeader
        title={t("tab_budgets")}
        description={x("envelopesIntro")}
        actions={<NewEnvelope categories={categories} />}
      />
      <PlanningTabs current="budgets" />
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <BudgetMethodNav
          current="envelopes"
          month={input.month && view.month}
        />
        <MonthSwitcher
          month={view.month}
          basePath="/app/planning/budgets/envelopes"
        />
      </div>
      <Card className="mb-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
          <div className="flex min-w-0 flex-1 basis-72 items-start gap-3">
            <IconTile
              icon={Mails}
              tone={negative ? "danger" : "primary"}
              size="lg"
            />
            <div className="min-w-0">
              <h2 className="text-[13px] leading-5 font-medium text-muted-foreground">
                {x("toAssign")}
              </h2>
              <p className="text-2xl leading-8 font-semibold tracking-tight [overflow-wrap:anywhere]">
                <MoneyValue value={view.toAssign} tone="auto" />
              </p>
              <p className="mt-0.5 text-xs leading-4 text-muted-foreground">
                {x("toAssignNote")}
              </p>
            </div>
          </div>
          {view.items.length > 0 && (
            <StatGrid className="min-w-0 flex-1 basis-72 grid-cols-3 [&_dd]:[overflow-wrap:anywhere]">
              <Stat label={x("envelopeAssigned")}>
                <MoneyValue value={sum((r) => r.assigned)} />
              </Stat>
              <Stat label={x("envelopeSpent")}>
                <MoneyValue value={sum((r) => r.spent)} />
              </Stat>
              <Stat label={t("available")}>
                <MoneyValue value={sum((r) => r.available)} tone="auto" />
              </Stat>
            </StatGrid>
          )}
        </div>
        {negative && (
          <Notice tone="warning" className="mt-3">
            {x("toAssignNegative")}
          </Notice>
        )}
      </Card>
      {view.items.length === 0 ? (
        <EmptyState
          icon={Mails}
          heading="p"
          title={x("envelopesEmpty")}
          description={x("envelopesEmptyNote")}
        />
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {view.items.map(({ envelope, result }) => {
            const base = new Money(result.carry).plus(result.assigned);
            const over = new Money(result.available).isNegative();
            // Display only: the figures themselves stay exact strings.
            const percent = base.gt(0)
              ? Number(new Money(result.spent).div(base).times(100).toFixed(0))
              : new Money(result.spent).gt(0)
                ? 100
                : 0;
            const names = envelope.categoryIds
              .map(categoryName)
              .filter(Boolean);
            return (
              <li key={envelope.id} className="min-w-0">
                <Card className="flex h-full flex-col gap-2.5 p-3.5">
                  <div className="flex min-w-0 items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex min-w-0 flex-wrap items-center gap-x-1.5">
                        <h3 className="min-w-0 text-sm leading-5 font-semibold [overflow-wrap:anywhere]">
                          {envelope.name}
                        </h3>
                        {over && (
                          <Badge tone="danger">{x("envelopeOver")}</Badge>
                        )}
                      </div>
                      <p className="line-clamp-2 text-xs leading-4 text-muted-foreground [overflow-wrap:anywhere]">
                        {names.length
                          ? names.join(" · ")
                          : x("envelopeNoCategories")}
                      </p>
                    </div>
                    <EnvelopeActions
                      envelope={envelope}
                      month={view.month}
                      monthLabel={monthLabel}
                      assigned={result.assigned}
                      others={view.items
                        .filter((o) => o.envelope.id !== envelope.id)
                        .map((o) => ({
                          id: o.envelope.id,
                          name: o.envelope.name,
                        }))}
                      categories={categories}
                    />
                  </div>
                  <div>
                    <p className="text-xs leading-4 text-muted-foreground">
                      {t("available")}
                    </p>
                    <p className="text-lg leading-6 font-semibold tracking-tight [overflow-wrap:anywhere]">
                      <MoneyValue value={result.available} tone="auto" />
                    </p>
                  </div>
                  <Meter
                    value={percent}
                    tone={over ? "danger" : "primary"}
                    label={x("envelopeUsage", { name: envelope.name })}
                  />
                  <StatGrid className="grid-cols-3 [&_dd]:[overflow-wrap:anywhere]">
                    <Stat label={x("envelopeCarry")}>
                      <MoneyValue value={result.carry} tone="auto" />
                    </Stat>
                    <Stat label={x("envelopeAssigned")}>
                      <MoneyValue value={result.assigned} />
                    </Stat>
                    <Stat label={x("envelopeSpent")}>
                      <MoneyValue value={result.spent} />
                    </Stat>
                  </StatGrid>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
      {view.archived.length > 0 && (
        <Disclosure
          variant="card"
          className="mt-3"
          icon={Archive}
          summary={x("envelopesArchived")}
          meta={<Badge>{view.archived.length}</Badge>}
        >
          <ul className="divide-y divide-divider text-[13px]">
            {view.archived.map((envelope) => (
              <li
                key={envelope.id}
                className="flex flex-wrap items-center justify-between gap-2 py-1.5"
              >
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  {envelope.name}
                </span>
                <RestoreEnvelope id={envelope.id} version={envelope.version} />
              </li>
            ))}
          </ul>
        </Disclosure>
      )}
    </>
  );
}
