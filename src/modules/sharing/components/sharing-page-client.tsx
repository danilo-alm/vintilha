"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { X } from "lucide-react";
import { SharingIcon, TransactionsIcon } from "@/components/icons";
import type { ReactNode } from "react";
import { Anchor, AnchorFigure, Breakdown } from "@/components/financial/anchor";
import { Badge } from "@/components/ui/badge";
import { CollectionCard } from "@/components/ui/collection-card";
import { EmptyState } from "@/components/ui/empty-state";
import { IconTile } from "@/components/ui/icon-tile";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/panel";
import { Stat, StatGrid } from "@/components/ui/stat";
import { useSharingPage } from "@/lib/entity-selectors";
import { SettleAction } from "@/modules/sharing/components/settle-form";
import { NewRecordAction } from "@/modules/sharing/components/new-record";
import { me } from "@/modules/sharing/domain/sharing";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import {
  absoluteAmount,
  isPositive,
} from "@/modules/transactions/read-models/amounts";

/** Balances, direct debts and splits computed from the synced entities. */
export function SharingPageClient({
  requestedPerson,
  splitId = null,
  skeleton,
}: {
  requestedPerson: string | null;
  /** The expense the person came to split: its form opens with it. */
  splitId?: string | null;
  skeleton: ReactNode;
}) {
  const t = useTranslations("Sharing");
  const { dateTime } = useFormatter();
  const query = useSharingPage(requestedPerson, splitId);
  if (query.error)
    return (
      <>
        <PageHeader title={t("title")} />
        <Notice tone="danger" role="alert">
          {t("loadError")}{" "}
          <button
            type="button"
            className="font-medium underline underline-offset-2"
            onClick={query.retry}
          >
            {t("retry")}
          </button>
        </Notice>
      </>
    );
  if (!query.data) return skeleton;
  const {
    owed,
    owing,
    owedTotal,
    owingTotal,
    people,
    person,
    payable,
    expenses,
    obligations,
    today,
    start,
  } = query.data;
  const day = (value: string) =>
    dateTime(new Date(`${value}T12:00:00Z`), {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  const entries = query.data.entries.map((entry) => ({
    ...entry,
    dateLabel: day(entry.date),
  }));
  const name = (value: string) => (value === me ? t("you") : value);
  const side = (
    key: "owedToMe" | "iOwe",
    list: typeof owed,
    total: string,
    empty: string,
    className?: string,
  ) => (
    <AnchorFigure
      className={className}
      label={t(key)}
      value={<MoneyValue value={total} />}
      aside={list.length === 0 && empty}
    >
      {list.length > 0 && (
        <Breakdown
          className="mt-2"
          items={list.map((b) => ({
            key: b.person,
            label: <span className="[overflow-wrap:anywhere]">{b.person}</span>,
            value: <MoneyValue value={absoluteAmount(b.balance)} />,
            href:
              person === b.person
                ? "/app/sharing"
                : `/app/sharing?person=${encodeURIComponent(b.person)}`,
            current: person === b.person,
          }))}
        />
      )}
    </AnchorFigure>
  );
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("intro")}
        actions={
          <NewRecordAction
            key={splitId}
            today={today}
            people={people}
            entries={entries}
            start={start}
          />
        }
      />
      <Anchor bodyClassName="grid gap-x-10 gap-y-4 md:grid-cols-2">
        {side("owedToMe", owed, owedTotal, t("owedEmpty"))}
        {side(
          "iOwe",
          owing,
          owingTotal,
          t("owingEmpty"),
          "border-t border-divider pt-4 md:border-s md:border-t-0 md:ps-10 md:pt-0",
        )}
      </Anchor>
      {person && (
        <div className="mt-3">
          <Link
            href="/app/sharing"
            scroll={false}
            aria-label={t("clearFilter", { name: person })}
            className="inline-flex min-h-11 items-center gap-1 pointer-fine:min-h-6"
          >
            <Badge tone="primary">
              {person}
              <X aria-hidden="true" />
            </Badge>
          </Link>
        </div>
      )}
      <Section title={t("obligations")} description={t("obligationNote")}>
        {obligations.length === 0 ? (
          <EmptyState
            icon={TransactionsIcon}
            heading="p"
            title={t("obligationsEmpty")}
            description={t("obligationsEmptyNote")}
          />
        ) : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {obligations.map((item) => {
              const iReceive = item.creditor === me;
              const other = iReceive ? item.debtor : item.creditor;
              const hasOpen = isPositive(item.open);
              return (
                <li key={item.id} className="min-w-0">
                  <CollectionCard
                    id={`obligation-${item.id}`}
                    href={`/app/sharing/${item.id}`}
                    title={item.description}
                    mark={<IconTile icon={TransactionsIcon} />}
                    subtitle={
                      <>
                        <span className="sr-only">
                          {t("obligationBadge")}.{" "}
                        </span>
                        {`${day(item.date)} · ${t(iReceive ? "receiveFrom" : "payTo", { name: other })}`}
                      </>
                    }
                    badges={
                      <Badge tone={hasOpen ? "warning" : "success"}>
                        {t(hasOpen ? "stateOpen" : "obligationSettled")}
                      </Badge>
                    }
                    primary={
                      <StatGrid className="grid-cols-1 sm:grid-cols-2 [&_.money]:whitespace-normal [&_.money]:[overflow-wrap:anywhere] [&_wbr]:inline">
                        <Stat label={t("originalAmount")}>
                          <MoneyValue value={item.amount} />
                        </Stat>
                        <Stat
                          label={t(
                            iReceive ? "remainingReceive" : "remainingPay",
                          )}
                          emphasis
                        >
                          <MoneyValue value={item.open} tone="auto" />
                        </Stat>
                      </StatGrid>
                    }
                    action={
                      hasOpen && (
                        <SettleAction
                          expenseId={item.id}
                          description={item.description}
                          open={[{ person: other, amount: item.open }]}
                          accounts={payable}
                          today={today}
                          iPaid={iReceive}
                        />
                      )
                    }
                  />
                </li>
              );
            })}
          </ul>
        )}
      </Section>
      <Section title={t("expenses")} description={t("expensesNote")}>
        {expenses.length === 0 ? (
          <EmptyState
            icon={SharingIcon}
            heading="p"
            title={t("empty")}
            description={t("emptyNote")}
          />
        ) : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {expenses.map((expense) => {
              const iPaid = expense.paidBy === me;
              const open = expense.open.filter((o) => isPositive(o.amount));
              return (
                <li key={expense.id} className="min-w-0">
                  <CollectionCard
                    id={`split-${expense.id}`}
                    href={`/app/sharing/${expense.id}`}
                    title={expense.description}
                    mark={<IconTile icon={SharingIcon} />}
                    subtitle={
                      <>
                        <span className="sr-only">{t("splitBadge")}. </span>
                        {`${day(expense.date)} · ${t("paidByName", { name: name(expense.paidBy) })} · ${t(`method_${expense.method}`)}`}
                      </>
                    }
                    badges={
                      <Badge tone={open.length ? "warning" : "success"}>
                        {t(open.length ? "stateOpen" : "stateSettled")}
                      </Badge>
                    }
                    primary={
                      <StatGrid className="flex flex-wrap gap-x-5">
                        <Stat label={t("total")}>
                          <MoneyValue value={expense.total} />
                        </Stat>
                        <Stat label={t("disbursed")}>
                          <MoneyValue value={expense.disbursed} tone="auto" />
                        </Stat>
                        <Stat label={t("myShare")}>
                          <span className="font-semibold">
                            <MoneyValue value={expense.myShare} tone="auto" />
                          </span>
                        </Stat>
                      </StatGrid>
                    }
                    action={
                      open.length > 0 && (
                        <SettleAction
                          expenseId={expense.id}
                          description={expense.description}
                          open={open}
                          initialPerson={person ?? undefined}
                          accounts={payable}
                          today={today}
                          iPaid={iPaid}
                        />
                      )
                    }
                    footer={
                      open.length > 0 && (
                        <ul className="flex flex-wrap gap-x-3 gap-y-0.5">
                          {open.slice(0, 3).map((o) => (
                            <li key={o.person}>
                              {t.rich(iPaid ? "personOwes" : "iOwePerson", {
                                name: o.person,
                                value: () => <MoneyValue value={o.amount} />,
                              })}
                            </li>
                          ))}
                          {open.length > 3 && (
                            <li>
                              {t("morePeople", { count: open.length - 3 })}
                            </li>
                          )}
                        </ul>
                      )
                    }
                  />
                </li>
              );
            })}
          </ul>
        )}
      </Section>
    </>
  );
}
