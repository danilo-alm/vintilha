"use client";

import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Archive, Plus } from "lucide-react";
import { Anchor, AnchorFigure, Breakdown } from "@/components/financial/anchor";
import { ShareBar } from "@/components/financial/share-bar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { FormDialog } from "@/components/ui/form-dialog";
import { Masked } from "@/components/ui/meter";
import { Notice } from "@/components/ui/notice";
import { Stat, StatGrid } from "@/components/ui/stat";
import { usePlanningPage } from "@/lib/entity-selectors";
import { useMonthName } from "@/lib/use-day-month";
import { BlockTitle } from "@/modules/overview/components/home-blocks";
import { LabelIcon } from "@/modules/transactions/components/label-icon";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import type { envelopesPage } from "../read-models/pages";
import { envelopeProgress, envelopesTotals } from "../read-models/planning";
import { BudgetHead } from "./budget-method-nav";
import {
  DistributeForm,
  EnvelopeActions,
  EnvelopeForm,
  MoveForm,
  RestoreEnvelope,
} from "./envelope-editor";
import { MenuDialog } from "./menu-dialog";
import { PlanningFailure } from "./planning-head";

type View = ReturnType<typeof envelopesPage>;

/** One envelope: what is left in it, and in the line below what it had and what already left. */
function EnvelopeRow({
  item,
  view,
  month,
}: {
  item: View["items"][number];
  view: View;
  month: string;
}) {
  const x = useTranslations("PlanningExtras");
  const p = useTranslations("Plans");
  const format = useFormatter();
  const { envelope, result } = item;
  const { over, exceeded, left, had, percent } = envelopeProgress(result);
  const names = envelope.categoryIds.flatMap(
    (id) => view.categories.find((c) => c.id === id)?.name ?? [],
  );
  const icon =
    view.categories.find(({ id }) => id === envelope.categoryIds[0])?.icon ??
    "tag";
  return (
    <li className="border-b border-divider last:border-b-0">
      <details className="py-1">
        <summary className="-mx-2 flex cursor-pointer list-none flex-col gap-2 rounded-lg px-2 py-2.5 transition-colors hover:bg-subtle/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
          <span className="flex items-center gap-2.5">
            <LabelIcon icon={icon} className="size-[19px]" />
            <span
              className="min-w-0 flex-1 truncate text-[15px] leading-5 font-medium"
              title={envelope.name}
            >
              {envelope.name}
            </span>
            {over && <Badge tone="danger">{x("envelopeOver")}</Badge>}
            <MoneyValue
              value={exceeded ?? result.available}
              tone={over ? "danger" : "auto"}
              className="shrink-0 text-base leading-5 font-semibold"
            />
          </span>
          <ShareBar
            size="lg"
            parts={[
              {
                key: over ? "over" : "left",
                share: over ? 100 : left,
                fill: over ? "danger" : "today",
              },
            ]}
          />
          <span className="text-[13px] leading-[1.125rem] text-muted-foreground">
            <span className="sr-only">
              {x("envelopeUsage", { name: envelope.name })}:{" "}
              <Masked>{percent}%</Masked>.{" "}
            </span>
            {p.rich(over ? "envelopeBeyond" : "envelopeRest", {
              had: () => <MoneyValue value={had} />,
              spent: () => <MoneyValue value={result.spent} />,
            })}
          </span>
        </summary>
        <div className="space-y-3 pt-2 pb-3">
          <StatGrid className="grid-cols-2 sm:grid-cols-4">
            <Stat label={x("envelopeCarry")}>
              <MoneyValue value={result.carry} tone="auto" />
            </Stat>
            <Stat label={x("envelopeAssigned")}>
              <MoneyValue value={result.assigned} />
            </Stat>
            <Stat label={x("envelopeCategories")} className="col-span-2">
              {names.length ? format.list(names) : x("envelopeNoCategories")}
            </Stat>
          </StatGrid>
          <EnvelopeActions
            envelope={envelope}
            month={view.month}
            monthLabel={month}
            categories={view.categories}
          />
        </div>
      </details>
    </li>
  );
}

/** How today's money without a destination is reached: every part opens where it comes from. */
function UnassignedSum({ money }: { money: NonNullable<View["unassigned"]> }) {
  const p = useTranslations("Plans");
  const common = useTranslations("Common");
  const parts = [
    {
      key: "reserved",
      label: p("savedForGoals"),
      value: money.reserved,
      href: "/app/planning/goals",
    },
    {
      key: "invoices",
      label: p("unassignedInvoices"),
      value: money.invoices,
      href: "/app/cards",
    },
    {
      key: "envelopes",
      label: p("unassignedEnvelopes"),
      value: money.envelopes,
    },
  ].filter(({ value }) => value !== "0.00");
  return (
    <Breakdown
      className="text-[15px]"
      items={[
        {
          key: "balance",
          label: p("accountsToday"),
          value: <MoneyValue value={money.balance} tone="auto" />,
          href: "/app/accounts",
        },
        ...parts.map(({ value, ...part }) => ({
          ...part,
          value: <MoneyValue value={value} />,
          minus: true,
          minusLabel: common("sum_minus"),
        })),
      ]}
    />
  );
}

export function EnvelopesPageClient({
  input,
  skeleton,
}: {
  input: { month?: string };
  skeleton: ReactNode;
}) {
  const x = useTranslations("PlanningExtras");
  const p = useTranslations("Plans");
  const monthName = useMonthName();
  const [idea, setIdea] = useState<string | null>(null);
  const button = useRef<HTMLElement | null>(null);
  const query = new URLSearchParams();
  if (typeof input.month === "string") query.set("month", input.month);
  const result = usePlanningPage("envelopes", query.toString());
  if (result.error) return <PlanningFailure onRetry={() => result.retry()} />;
  if (!result.data) return skeleton;
  const view = result.data;
  const month = monthName(view.month);
  const totals = envelopesTotals(view);
  const started = view.ideas.find(({ id }) => id === idea);
  const envelopes = view.items.map(({ envelope, result: one }) => ({
    id: envelope.id,
    name: envelope.name,
    version: envelope.version,
    assigned: one.assigned,
  }));
  const form = (
    <EnvelopeForm
      month={view.month}
      monthLabel={month}
      categories={view.categories}
    />
  );
  const create = (short: boolean) => (
    <FormDialog
      title={x("envelopeNew")}
      triggerLabel={x("envelopeNew")}
      triggerShort={short ? p("newShortM") : undefined}
      triggerIcon="plus"
      description={x("envelopeNote")}
    >
      {form}
    </FormDialog>
  );
  const figure = (
    <AnchorFigure
      label={p("noDestination")}
      value={<MoneyValue value={view.unassigned?.amount ?? null} tone="auto" />}
      help={x("toAssignNote")}
    />
  );
  const origin = view.unassigned ? (
    <UnassignedSum money={view.unassigned} />
  ) : (
    <Button asChild variant="soft">
      <Link href="/app/accounts">{p("unassignedStart")}</Link>
    </Button>
  );
  return (
    <>
      <BudgetHead
        current="envelopes"
        month={view.month}
        chosen={Boolean(input.month)}
        create={create}
      />
      {view.items.length === 0 ? (
        <Anchor bodyClassName="grid gap-x-10 gap-y-6 lg:grid-cols-2 lg:px-10 lg:py-8">
          <div className="min-w-0">
            {figure}
            {view.ideas.length > 0 && <div className="mt-3">{origin}</div>}
            <p className="mt-3.5 text-base leading-6 text-muted-foreground">
              {p("envelopeWhat")}
            </p>
            <div className="mt-3.5">
              <FormDialog
                title={x("envelopeNew")}
                triggerLabel={p("envelopeFirst")}
                fill
                triggerIcon="none"
                description={x("envelopeNote")}
              >
                {form}
              </FormDialog>
            </div>
          </div>
          {view.ideas.length === 0 ? (
            <div className="min-w-0 self-center">{origin}</div>
          ) : (
            <div className="min-w-0">
              <h2 className="mb-1 text-sm leading-5 font-semibold">
                {p("envelopeIdeas")}
              </h2>
              <ul>
                {view.ideas.map((one) => (
                  <li
                    key={one.id}
                    className="flex min-h-13 items-center gap-3 border-b border-divider last:border-b-0"
                  >
                    <LabelIcon
                      icon={
                        view.categories.find(({ id }) => id === one.categoryId)
                          ?.icon ?? "tag"
                      }
                      className="size-5"
                    />
                    <span
                      className="min-w-0 flex-1 truncate text-[15px] leading-5"
                      title={one.name}
                    >
                      {one.name}
                    </span>
                    <MoneyValue
                      value={one.limit}
                      className="text-[15px] font-medium text-muted-foreground"
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      className="-me-2.5 text-primary"
                      aria-label={p("envelopeFrom", { name: one.name })}
                      onClick={(event) => {
                        button.current = event.currentTarget;
                        setIdea(one.id);
                      }}
                    >
                      <Plus aria-hidden="true" />
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Anchor>
      ) : (
        <Anchor bodyClassName="grid items-center gap-x-10 gap-y-3 lg:grid-cols-2">
          <div className="min-w-0">
            {figure}
            {totals.overAssigned && (
              <Notice tone="warning" className="mt-3">
                {x("toAssignNegative")}
              </Notice>
            )}
            <div className="action-row mt-3.5 flex flex-wrap gap-2">
              <FormDialog
                title={x("envelopeAllocate")}
                triggerLabel={x("envelopeAllocate")}
                triggerIcon="none"
              >
                <DistributeForm
                  envelopes={envelopes}
                  month={view.month}
                  monthLabel={month}
                />
              </FormDialog>
              {envelopes.length > 1 && (
                <FormDialog
                  title={p("envelopeMove")}
                  triggerLabel={p("envelopeMove")}
                  triggerVariant="soft"
                  triggerIcon="none"
                >
                  <MoveForm
                    envelopes={envelopes}
                    month={view.month}
                    monthLabel={month}
                  />
                </FormDialog>
              )}
            </div>
          </div>
          <div className="min-w-0">{origin}</div>
        </Anchor>
      )}
      {view.items.length > 0 && (
        <Card className="mt-3 min-w-0 px-4 py-4.5 sm:mt-4 sm:px-6 sm:py-5.5">
          <section>
            <BlockTitle title={x("methodEnvelopes")}>
              <MoneyValue
                value={totals.assigned}
                className="text-[17px] leading-6 font-semibold"
              />
            </BlockTitle>
            <ul className="mt-1">
              {view.items.map((item) => (
                <EnvelopeRow
                  key={item.envelope.id}
                  item={item}
                  view={view}
                  month={month}
                />
              ))}
            </ul>
          </section>
        </Card>
      )}
      {view.archived.length > 0 && (
        <Disclosure
          variant="card"
          className="mt-3 sm:mt-4"
          icon={Archive}
          summary={x("envelopesArchived")}
          meta={<Badge>{view.archived.length}</Badge>}
        >
          <ul className="divide-y divide-divider text-[15px]">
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
      {started && (
        <MenuDialog
          title={x("envelopeNew")}
          size="lg"
          fallbackFocus={button}
          onClose={() => setIdea(null)}
        >
          <EnvelopeForm
            start={started}
            month={view.month}
            monthLabel={month}
            categories={view.categories}
          />
        </MenuDialog>
      )}
    </>
  );
}
