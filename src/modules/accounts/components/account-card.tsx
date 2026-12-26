"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { ShareBar, type ShareFill } from "@/components/financial/share-bar";
import { Masked } from "@/components/ui/meter";
import { Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CollectionCard } from "@/components/ui/collection-card";
import { FormDialog } from "@/components/ui/form-dialog";
import { todayInBrazil } from "@/lib/brazil-date";
import { BalanceLine } from "@/modules/balances/components/balance-line";
import { BalanceReferenceForm } from "@/modules/balances/components/balance-reference-form";
import type { BalanceSummary } from "@/modules/balances/domain/balance";
import { findInstitution } from "@/modules/institutions/catalog";
import { presentationCurrency } from "@/modules/currencies/domain/fx";
import type { AccountView } from "../domain/account";
import { accountIcon } from "@/modules/accounts/components/account-type-icon";

export function AccountCard({
  account,
  summary,
  part,
}: {
  account: AccountView;
  summary?: BalanceSummary;
  /** Its part of the total, with the color it has in the bar above the list. */
  part?: { share: number; fill: ShareFill };
}) {
  const t = useTranslations("PersistentAccounts");
  const b = useTranslations("Balances");
  const extras = useTranslations("AccountsExtras");
  const format = useFormatter();
  const institution = findInstitution(account.institutionId);
  const foreign = account.currency !== presentationCurrency;
  // Foreign balance without a known rate: it stays out of the total and says why.
  const withoutRate = foreign && !!summary?.balance && !summary.presentation;
  return (
    <li className="min-w-0">
      <CollectionCard
        id={`account-${account.id}`}
        href={`/app/accounts/${account.id}`}
        title={account.nickname}
        subtitle={[
          institution?.name,
          // The ending already tells two accounts of a bank apart; the type is for the others.
          account.maskedIdentifier && institution
            ? extras("identifierShort", { value: account.maskedIdentifier })
            : t(account.type),
        ]
          .filter(Boolean)
          .join(" · ")}
        accent={institution?.accent}
        secondaryAccent={institution?.secondaryAccent}
        logo={institution?.logo}
        icon={accountIcon(account)}
        badges={
          account.favorite ? (
            <span
              className="inline-flex text-muted-foreground"
              title={t("favorite")}
            >
              <Star aria-hidden="true" className="size-3.5 fill-current" />
              <span className="sr-only">{t("favorite")}</span>
            </span>
          ) : undefined
        }
        primary={
          <>
            <p className="text-2xl leading-8 font-semibold tracking-tight [overflow-wrap:anywhere]">
              <BalanceLine summary={summary} />
            </p>
            {summary?.positions?.partial && (
              <p className="mt-0.5 text-xs leading-4 text-warning">
                {extras("positionsPartial")}
              </p>
            )}
            {foreign && summary?.presentation && (
              <p className="mt-0.5 text-xs leading-4 text-muted-foreground">
                {extras("presentationLabel")}:{" "}
                <MoneyValue value={summary.presentation} />
              </p>
            )}
            {withoutRate && (
              <p className="mt-0.5 text-xs leading-4 text-warning">
                {extras("noRateShort")}
              </p>
            )}
          </>
        }
        footer={
          part || summary?.pendingCount ? (
            <div className="space-y-1.5">
              {part && (
                <div className="flex items-center gap-2.5">
                  <ShareBar size="sm" parts={[{ key: account.id, ...part }]} />
                  <span className="shrink-0 tabular-nums">
                    <Masked>
                      {extras("shareOfTotal", {
                        share: format.number(part.share / 100, {
                          style: "percent",
                          maximumFractionDigits: part.share < 1 ? 1 : 0,
                        }),
                      })}
                    </Masked>
                  </span>
                </div>
              )}
              {summary && summary.pendingCount > 0 && (
                <p>
                  {b("pending")}: {summary.pendingCount} ·{" "}
                  <MoneyValue
                    value={summary.pendingAmount}
                    currency={account.currency}
                  />
                </p>
              )}
            </div>
          ) : undefined
        }
        action={
          summary?.positions ? undefined : !summary?.reference ? (
            <FormDialog
              title={b("formNew")}
              triggerLabel={b("setReference")}
              triggerVariant="soft"
              triggerSize="sm"
            >
              <BalanceReferenceForm
                accountId={account.id}
                reference={null}
                today={todayInBrazil()}
                currency={account.currency}
              />
            </FormDialog>
          ) : withoutRate ? (
            <Button asChild variant="soft" size="sm">
              <Link href={`/app/accounts/rates?currency=${account.currency}`}>
                {extras("setRate")}
              </Link>
            </Button>
          ) : undefined
        }
      />
    </li>
  );
}
