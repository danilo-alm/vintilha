"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { ArrowLeftRight, HandCoins } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { Stat, StatGrid } from "@/components/ui/stat";
import { me, type Settlement } from "../domain/sharing";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { DeleteSplit } from "./delete-split";
import { SettleAction } from "./settle-form";
import { isPositive } from "@/modules/transactions/read-models/amounts";

export function ObligationDetail({
  item,
  accounts,
  today,
}: {
  item: {
    id: string;
    description: string;
    date: string;
    debtor: string;
    creditor: string;
    amount: string;
    open: string;
    settlements: Settlement[];
  };
  accounts: { id: string; nickname: string }[];
  today: string;
}) {
  const t = useTranslations("Sharing");
  const { dateTime } = useFormatter();
  const day = (value: string) =>
    dateTime(new Date(`${value}T12:00:00Z`), {
      dateStyle: "medium",
      timeZone: "UTC",
    });
  const iReceive = item.creditor === me;
  const other = iReceive ? item.debtor : item.creditor;
  const hasOpen = isPositive(item.open);
  const name = (person: string) => (person === me ? t("you") : person);
  return (
    <>
      <PageHeader
        back={{ href: "/app/sharing", label: t("title") }}
        title={item.description}
        description={`${day(item.date)} · ${t(iReceive ? "receiveFrom" : "payTo", { name: other })}`}
        meta={
          <>
            <Badge>{t("obligationBadge")}</Badge>
            <Badge tone={hasOpen ? "warning" : "success"}>
              {t(hasOpen ? "stateOpen" : "obligationSettled")}
            </Badge>
          </>
        }
        actions={
          item.settlements.length === 0 && (
            <DeleteSplit id={item.id} kind="obligation" />
          )
        }
      />
      <div className="grid items-start gap-3 lg:grid-cols-2">
        <Panel
          icon={HandCoins}
          tone="primary"
          title={t("obligationBadge")}
          description={t("obligationNote")}
        >
          <dl className="mb-4 grid grid-cols-2 gap-3 text-[13px]">
            <div className="min-w-0">
              <dt className="text-muted-foreground">{t("debtor")}</dt>
              <dd className="mt-1 font-medium [overflow-wrap:anywhere]">
                {name(item.debtor)}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-muted-foreground">{t("creditor")}</dt>
              <dd className="mt-1 font-medium [overflow-wrap:anywhere]">
                {name(item.creditor)}
              </dd>
            </div>
          </dl>
          <StatGrid className="grid-cols-1 sm:grid-cols-2 [&_.money]:whitespace-normal [&_.money]:[overflow-wrap:anywhere] [&_wbr]:inline">
            <Stat label={t("originalAmount")}>
              <MoneyValue value={item.amount} />
            </Stat>
            <Stat
              label={t(iReceive ? "remainingReceive" : "remainingPay")}
              emphasis
            >
              <MoneyValue value={item.open} tone="auto" />
            </Stat>
          </StatGrid>
          {hasOpen && (
            <div className="mt-4">
              <SettleAction
                expenseId={item.id}
                description={item.description}
                open={[{ person: other, amount: item.open }]}
                accounts={accounts}
                today={today}
                iPaid={iReceive}
              />
            </div>
          )}
        </Panel>
        <Panel
          icon={ArrowLeftRight}
          tone="success"
          title={t("settlements")}
          flush={item.settlements.length > 0}
        >
          {item.settlements.length === 0 ? (
            <p className="text-[13px] leading-5 text-muted-foreground">
              {t("obligationSettlementsEmpty")}
            </p>
          ) : (
            <>
              <ul className="divide-y divide-divider">
                {item.settlements.map((payment) => (
                  <li key={payment.id} className="px-4 py-2.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <p className="min-w-0 text-[13px] leading-5 font-medium [overflow-wrap:anywhere]">
                        {payment.person}
                      </p>
                      <p className="text-[13px] leading-5 font-semibold">
                        <MoneyValue value={payment.amount} />
                      </p>
                    </div>
                    <p className="flex flex-wrap items-center gap-x-2 text-xs leading-4 text-muted-foreground">
                      {day(payment.date)}
                      <Link
                        href={`/app/transactions/${payment.entryId}`}
                        className="inline-flex min-h-11 items-center text-xs font-medium text-primary hover:underline pointer-fine:min-h-6"
                      >
                        {t("openReimbursement")}
                      </Link>
                    </p>
                  </li>
                ))}
              </ul>
              <div className="border-t border-divider p-3">
                <Notice role="note">{t("obligationCannotDelete")}</Notice>
              </div>
            </>
          )}
        </Panel>
      </div>
    </>
  );
}
