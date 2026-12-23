"use client";

import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { CollectionCard } from "@/components/ui/collection-card";
import type { AccountView } from "@/modules/accounts/domain/account";
import { findInstitution } from "@/modules/institutions/catalog";
import { formatDay } from "@/modules/transactions/components/entry-list";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { differenceResult } from "@/modules/balances/domain/balance";
import type { reconciliationList } from "../read-models/reconciliations";
import { accountIcon } from "@/modules/accounts/components/account-type-icon";

export type ReconciliationListItem = ReturnType<
  typeof reconciliationList
>[number];

export function ReconciliationCard({
  item,
  account,
}: {
  item: ReconciliationListItem;
  account?: Pick<
    AccountView,
    "nickname" | "institutionId" | "currency" | "type"
  >;
}) {
  const t = useTranslations("Reconciliation");
  const locale = useLocale();
  const institution = findInstitution(account?.institutionId ?? null);
  const currency = account?.currency ?? "BRL";
  const open = item.status === "open";
  const matches = differenceResult(item.difference) === "matches";
  return (
    <li className="min-w-0">
      <CollectionCard
        id={`reconciliation-${item.id}`}
        href={`/app/reconciliation/${item.id}`}
        title={account?.nickname ?? t("account")}
        subtitle={t("period", {
          from: formatDay(item.from, locale),
          to: formatDay(item.to, locale),
        })}
        accent={institution?.accent}
        secondaryAccent={institution?.secondaryAccent}
        logo={institution?.logo}
        icon={accountIcon(account)}
        badges={
          <Badge tone={open ? "warning" : "success"}>
            {t(open ? "stateOpen" : "stateClosed")}
          </Badge>
        }
        primary={
          <>
            <p className="text-xs text-muted-foreground">{t("difference")}</p>
            <p
              className={`mt-0.5 text-xl leading-7 font-semibold tracking-tight [overflow-wrap:anywhere] ${!matches && item.difference !== null ? "text-warning" : ""}`}
            >
              <MoneyValue
                value={item.difference}
                currency={currency}
                className={`whitespace-normal! ${matches ? "text-muted-foreground" : ""}`}
              />
            </p>
            {item.difference === null && (
              <p className="mt-0.5 text-xs leading-4 text-warning">
                {t(item.limitation ? "cardNoReference" : "cardBeforeReference")}
              </p>
            )}
          </>
        }
        footer={
          <div className="flex flex-wrap gap-x-4 gap-y-0.5">
            <span>
              {t("bank")}:{" "}
              <MoneyValue
                value={item.statementBalance}
                currency={currency}
                className="whitespace-normal!"
              />
            </span>
            <span>
              {t("calculated")}:{" "}
              <MoneyValue
                value={item.calculated}
                currency={currency}
                className="whitespace-normal!"
              />
            </span>
            {item.pendingCount > 0 && (
              <span>{t("pendingShort", { count: item.pendingCount })}</span>
            )}
          </div>
        }
      />
    </li>
  );
}
