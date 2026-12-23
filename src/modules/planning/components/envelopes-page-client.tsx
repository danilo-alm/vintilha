"use client";

import type { ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { usePlanningPage } from "@/lib/entity-selectors";
import { Archive, Mails } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Anchor, AnchorFigure, Breakdown } from "@/components/financial/anchor";
import { Card } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { EmptyState } from "@/components/ui/empty-state";
import { Meter } from "@/components/ui/meter";
import { MonthSwitcher } from "@/components/ui/month-switcher";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/panel";
import { Stat, StatGrid } from "@/components/ui/stat";
import { BudgetMethodNav } from "@/modules/planning/components/budget-method-nav";
import {
  EnvelopeActions,
  NewEnvelope,
  RestoreEnvelope,
} from "@/modules/planning/components/envelope-editor";
import { PlanningTabs } from "@/modules/planning/components/planning-tabs";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import {
  envelopeProgress,
  envelopesTotals,
} from "@/modules/planning/read-models/planning";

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
  const result = usePlanningPage("envelopes", query.toString());
  if (result.error)
    return (
      <>
        <PageHeader title={t("tab_budgets")} />
        <Notice tone="danger" role="alert">
          {x("loadError")}{" "}
          <button
            type="button"
            className="font-medium underline underline-offset-2"
            onClick={() => result.retry()}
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
  const totals = envelopesTotals(view);
  const negative = totals.overAssigned;
  return (
    <>
      <PlanningTabs current="budgets" />
      <PageHeader
        title={t("tab_budgets")}
        description={x("envelopesIntro")}
        actions={<NewEnvelope categories={categories} />}
      />
      <Anchor
        period={
          <MonthSwitcher
            month={view.month}
            basePath="/app/planning/budgets/envelopes"
          />
        }
      >
        <AnchorFigure
          label={x("toAssign")}
          value={<MoneyValue value={view.toAssign} />}
          help={x("toAssignNote")}
        >
          {view.items.length > 0 && (
            <Breakdown
              className="mt-2"
              items={(
                [
                  ["assigned", x("envelopeAssigned")],
                  ["spent", x("envelopeSpent")],
                  ["available", t("available")],
                ] as const
              ).map(([key, label]) => ({
                key,
                label,
                value: <MoneyValue value={totals[key]} />,
              }))}
            />
          )}
        </AnchorFigure>
        {negative && (
          <Notice tone="warning" className="mt-3">
            {x("toAssignNegative")}
          </Notice>
        )}
      </Anchor>
      <Section
        className="mt-5"
        title={x("byCategory")}
        actions={
          <BudgetMethodNav
            current="envelopes"
            month={input.month && view.month}
          />
        }
      >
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
              // Display only: the figures themselves stay exact strings.
              const { over, exceeded, percent } = envelopeProgress(result);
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
                        {exceeded === null
                          ? t("available")
                          : x("envelopeOverBy")}
                      </p>
                      <p className="text-lg leading-6 font-semibold tracking-tight [overflow-wrap:anywhere]">
                        <MoneyValue
                          value={exceeded ?? result.available}
                          tone={exceeded === null ? "auto" : "danger"}
                        />
                      </p>
                    </div>
                    <Meter
                      value={percent}
                      tone={over ? "danger" : "data"}
                      label={x("envelopeUsage", { name: envelope.name })}
                    />
                    <StatGrid className="flex flex-wrap gap-x-5">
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
      </Section>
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
