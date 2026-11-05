import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowLeftRight, HandCoins, Users, X } from "lucide-react";
import { privatePage } from "@/entrypoints/application";
import { Badge } from "@/components/ui/badge";
import { CollectionCard } from "@/components/ui/collection-card";
import { EmptyState } from "@/components/ui/empty-state";
import { IconTile } from "@/components/ui/icon-tile";
import { PageHeader } from "@/components/ui/page-header";
import { Panel, Section } from "@/components/ui/panel";
import { Stat, StatGrid } from "@/components/ui/stat";
import { todayInBrazil } from "@/lib/brazil-date";
import { cn } from "@/lib/utils";
import { dateFormatters } from "@/modules/planning/components/format";
import { addDays } from "@/modules/planning/domain/calendar";
import { SettleAction } from "@/modules/sharing/components/settle-form";
import { NewRecordAction } from "@/modules/sharing/components/new-record";
import { me } from "@/modules/sharing/domain/sharing";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { Money } from "@/modules/transactions/domain/ledger";

export default async function SharingPage({
  searchParams,
}: {
  searchParams: Promise<{ person?: string }>;
}) {
  const { sharing, ledger, accounts, cookie } = await privatePage();
  const t = await getTranslations("Sharing");
  const { day } = await dateFormatters();
  const input = await searchParams;
  const today = todayInBrazil();
  const [overview, accountList, recent] = await Promise.all([
    sharing.overview(cookie),
    accounts.list(cookie),
    ledger.query(cookie, { kind: "expense", from: addDays(today, -120) }),
  ]);
  // Reimbursements are recorded in BRL, the currency of every split.
  const payable = accountList.filter(
    (a) => !a.archived && a.currency === "BRL",
  );
  const linked = new Set(overview.expenses.map((e) => e.entryId));
  const entries = recent.entries
    .filter((e) => e.currency === "BRL" && !linked.has(e.id))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 60)
    .map((e) => ({
      id: e.id,
      date: e.date,
      dateLabel: day(e.date),
      description: e.description,
      amount: e.amount,
    }));
  const people = [
    ...new Set(
      [
        ...overview.expenses.flatMap((e) => e.people),
        ...overview.obligations.flatMap((item) => [item.debtor, item.creditor]),
      ].filter((p) => p !== me),
    ),
  ].sort((a, b) => a.localeCompare(b));
  const owed = overview.balances.filter((b) => new Money(b.balance).gt(0));
  const owing = overview.balances.filter((b) => new Money(b.balance).lt(0));
  const totalOf = (list: typeof owed) =>
    list
      .reduce((sum, b) => sum.plus(new Money(b.balance).abs()), new Money(0))
      .toFixed(2);
  const person =
    typeof input.person === "string" && people.includes(input.person)
      ? input.person
      : null;
  const expenses = person
    ? overview.expenses.filter((e) => e.people.includes(person))
    : overview.expenses;
  const obligations = person
    ? overview.obligations.filter(
        (item) => item.debtor === person || item.creditor === person,
      )
    : overview.obligations;
  const name = (value: string) => (value === me ? t("you") : value);
  const balanceColumn = (
    title: string,
    icon: typeof Users,
    tone: "success" | "rose",
    list: typeof owed,
    empty: string,
  ) => (
    <Panel icon={icon} tone={tone} title={title}>
      <p className="text-xl leading-7 font-semibold tracking-tight [overflow-wrap:anywhere]">
        <MoneyValue value={list.length ? totalOf(list) : "0.00"} tone="auto" />
      </p>
      {list.length === 0 ? (
        <p className="mt-1 text-xs leading-4 text-muted-foreground">{empty}</p>
      ) : (
        <ul className="mt-2 flex flex-col gap-0.5">
          {list.map((b) => (
            <li key={b.person}>
              <Link
                href={
                  person === b.person
                    ? "/app/sharing"
                    : `/app/sharing?person=${encodeURIComponent(b.person)}`
                }
                scroll={false}
                aria-current={person === b.person ? "true" : undefined}
                className={cn(
                  "-mx-2 flex min-h-11 items-center justify-between gap-3 rounded-md px-2 text-[13px] hover:bg-subtle focus-visible:outline-2 focus-visible:outline-ring pointer-fine:min-h-8",
                  person === b.person && "bg-primary-soft/60",
                )}
              >
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  {b.person}
                </span>
                <span className="shrink-0 font-medium">
                  <MoneyValue value={new Money(b.balance).abs().toFixed(2)} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("intro")}
        actions={
          <NewRecordAction today={today} people={people} entries={entries} />
        }
      />
      <div className="grid items-start gap-3 md:grid-cols-2">
        {balanceColumn(
          t("owedToMe"),
          HandCoins,
          "success",
          owed,
          t("owedEmpty"),
        )}
        {balanceColumn(t("iOwe"), Users, "rose", owing, t("owingEmpty"))}
      </div>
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
            icon={ArrowLeftRight}
            heading="p"
            title={t("obligationsEmpty")}
            description={t("obligationsEmptyNote")}
          />
        ) : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {obligations.map((item) => {
              const iReceive = item.creditor === me;
              const other = iReceive ? item.debtor : item.creditor;
              const hasOpen = new Money(item.open).gt(0);
              return (
                <li key={item.id} className="min-w-0">
                  <CollectionCard
                    id={`obligation-${item.id}`}
                    href={`/app/sharing/${item.id}`}
                    title={item.description}
                    mark={<IconTile icon={ArrowLeftRight} tone="primary" />}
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
            icon={Users}
            heading="p"
            title={t("empty")}
            description={t("emptyNote")}
          />
        ) : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {expenses.map((expense) => {
              const iPaid = expense.paidBy === me;
              const open = expense.open.filter((o) =>
                new Money(o.amount).gt(0),
              );
              return (
                <li key={expense.id} className="min-w-0">
                  <CollectionCard
                    id={`split-${expense.id}`}
                    href={`/app/sharing/${expense.id}`}
                    title={expense.description}
                    mark={<IconTile icon={Users} tone="sky" />}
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
                      <StatGrid className="grid-cols-3 [&_dd]:[overflow-wrap:anywhere]">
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
