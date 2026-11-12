"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { ArrowLeftRight, Link2, Users } from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { Stat, StatGrid } from "@/components/ui/stat";
import { usePrivatePageQuery } from "@/lib/private-page-query";
import { DeleteSplit } from "@/modules/sharing/components/delete-split";
import { ObligationDetail } from "@/modules/sharing/components/obligation-detail";
import { SettleAction } from "@/modules/sharing/components/settle-form";
import type { Sharing } from "@/modules/sharing/application/sharing";
import { me } from "@/modules/sharing/domain/sharing";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { isPositive } from "@/modules/transactions/read-models/amounts";

type Overview = Awaited<ReturnType<Sharing["overview"]>>;
type Expense = Overview["expenses"][number];
type Obligation = Overview["obligations"][number];
type DetailResponse = {
  expense?: Expense;
  obligation?: Obligation;
  accounts: { id: string; nickname: string }[];
  today: string;
};

const linkClass =
  "inline-flex min-h-11 items-center gap-1 text-xs font-medium text-primary hover:underline pointer-fine:min-h-6";

export function SharingDetailClient({
  id,
  skeleton,
}: {
  id: string;
  skeleton: ReactNode;
}) {
  const t = useTranslations("Sharing");
  const { dateTime } = useFormatter();
  const query = usePrivatePageQuery<DetailResponse>(
    ["private", "sharing", id],
    `/api/sharing/${encodeURIComponent(id)}/page`,
  );
  if (query.isError)
    return (
      <>
        <PageHeader title={t("title")} />
        <Notice tone="danger" role="alert">
          {t("loadError")}{" "}
          <button
            type="button"
            className="font-medium underline underline-offset-2"
            onClick={() => void query.refetch()}
          >
            {t("retry")}
          </button>
        </Notice>
      </>
    );
  if (!query.data) return skeleton;
  const { expense, obligation, accounts, today } = query.data;
  const day = (value: string) =>
    dateTime(new Date(`${value}T12:00:00Z`), {
      dateStyle: "medium",
      timeZone: "UTC",
    });
  if (obligation)
    return (
      <ObligationDetail item={obligation} accounts={accounts} today={today} />
    );
  if (!expense) return null;
  const iPaid = expense.paidBy === me;
  const open = expense.open.filter((item) => isPositive(item.amount));
  const openFor = (person: string) =>
    open.find((item) => item.person === person)?.amount ?? null;
  const name = (value: string) => (value === me ? t("you") : value);
  return (
    <>
      <PageHeader
        back={{ href: "/app/sharing", label: t("title") }}
        title={expense.description}
        description={`${day(expense.date)} · ${t("paidByName", { name: name(expense.paidBy) })} · ${t(`method_${expense.method}`)}`}
        meta={
          <>
            <Badge>{t("splitBadge")}</Badge>
            <Badge tone={open.length ? "warning" : "success"}>
              {t(open.length ? "stateOpen" : "stateSettled")}
            </Badge>
          </>
        }
        actions={
          expense.settlements.length === 0 && <DeleteSplit id={expense.id} />
        }
      />
      <Card className="mb-3 p-4">
        <StatGrid className="grid-cols-2 sm:grid-cols-3">
          <Stat label={t("total")}>
            <MoneyValue value={expense.total} />
          </Stat>
          <Stat label={t("disbursed")} hint={t("disbursedHint")}>
            <MoneyValue value={expense.disbursed} tone="auto" />
          </Stat>
          <Stat label={t("myShare")} hint={t("myShareHint")} emphasis>
            <MoneyValue value={expense.myShare} tone="auto" />
          </Stat>
        </StatGrid>
      </Card>
      <div className="grid items-start gap-3 lg:grid-cols-2">
        <Panel flush icon={Users} tone="sky" title={t("shares")}>
          <ul className="divide-y divide-divider">
            {expense.people.map((person) => {
              const pending = iPaid
                ? openFor(person)
                : person === expense.paidBy
                  ? openFor(person)
                  : null;
              return (
                <li key={person} className="px-4 py-2.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <p className="min-w-0 text-[13px] leading-5 font-medium [overflow-wrap:anywhere]">
                      {name(person)}
                    </p>
                    <p className="text-[13px] leading-5 font-semibold">
                      <MoneyValue value={expense.shares[person] ?? "0.00"} />
                    </p>
                  </div>
                  {pending && (
                    <div className="mt-0.5 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs leading-4 text-muted-foreground">
                        {t.rich(iPaid ? "personOwes" : "iOwePerson", {
                          name: person,
                          value: () => <MoneyValue value={pending} />,
                        })}
                      </p>
                      <SettleAction
                        expenseId={expense.id}
                        description={expense.description}
                        open={open}
                        initialPerson={person}
                        accounts={accounts}
                        today={today}
                        iPaid={iPaid}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </Panel>
        <div className="min-w-0 space-y-3">
          {expense.entryId && (
            <Panel icon={Link2} tone="primary" title={t("linkedEntry")}>
              <Link
                href={`/app/transactions/${expense.entryId}`}
                className={linkClass}
              >
                {t("openEntry")}
              </Link>
            </Panel>
          )}
          <Panel
            flush={expense.settlements.length > 0}
            icon={ArrowLeftRight}
            tone="success"
            title={t("settlements")}
          >
            {expense.settlements.length === 0 ? (
              <p className="text-[13px] leading-5 text-muted-foreground">
                {t("settlementsEmpty")}
              </p>
            ) : (
              <>
                <ul className="divide-y divide-divider">
                  {expense.settlements.map((settlement) => (
                    <li key={settlement.id} className="px-4 py-2.5">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <p className="min-w-0 text-[13px] leading-5 font-medium [overflow-wrap:anywhere]">
                          {settlement.person}
                        </p>
                        <p className="text-[13px] leading-5 font-semibold">
                          <MoneyValue value={settlement.amount} />
                        </p>
                      </div>
                      <p className="flex flex-wrap items-center gap-x-2 text-xs leading-4 text-muted-foreground">
                        {day(settlement.date)}
                        <Link
                          href={`/app/transactions/${settlement.entryId}`}
                          className={linkClass}
                        >
                          {t("openReimbursement")}
                        </Link>
                      </p>
                    </li>
                  ))}
                </ul>
                <div className="border-t border-divider p-3">
                  <Notice role="note">{t("cannotDelete")}</Notice>
                </div>
              </>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
