"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { Star } from "lucide-react";
import { InstitutionMark } from "@/components/financial/institution-identity";
import { Button } from "@/components/ui/button";
import { FormDialog } from "@/components/ui/form-dialog";
import { todayInBrazil } from "@/lib/brazil-date";
import { BalanceLine } from "@/modules/balances/components/balance-line";
import { BalanceReferenceForm } from "@/modules/balances/components/balance-reference-form";
import type { BalanceSummary } from "@/modules/balances/domain/balance";
import { presentationCurrency } from "@/modules/currencies/domain/fx";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import type { AccountView } from "../domain/account";
import { accountIcon } from "./account-type-icon";
import { useAccountPlace } from "./account-place";

/** An account in its group: the whole line leads to it, and the only button is the next step. */
export function AccountRow({
  account,
  summary,
}: {
  account: AccountView;
  summary?: BalanceSummary;
}) {
  const t = useTranslations("PersistentAccounts");
  const b = useTranslations("Balances");
  const extras = useTranslations("AccountsExtras");
  const { institution, place } = useAccountPlace()(account);
  const foreign = account.currency !== presentationCurrency;
  // Foreign balance without a known rate: it stays out of the total and says why.
  const withoutRate = foreign && !!summary?.balance && !summary.presentation;
  const id = `account-${account.id}`;
  const action = summary?.positions ? null : !summary?.reference ? (
    <FormDialog
      title={b("formNew")}
      triggerLabel={b("setReference")}
      triggerVariant="soft"
      triggerIcon="none"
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
  ) : null;
  return (
    <li className="relative border-b border-divider transition-colors last:border-0 hover:bg-subtle/60 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-ring sm:-mx-2 sm:px-2">
      <div className="flex min-h-14 items-center gap-2.5 py-2.5">
        <InstitutionMark
          accent={institution?.accent}
          secondaryAccent={institution?.secondaryAccent}
          logo={institution?.logo}
          icon={accountIcon(account)}
        />
        <div className="min-w-0 flex-1">
          <h3 className="text-[15px] leading-5 font-medium [overflow-wrap:anywhere]">
            <Link
              href={`/app/accounts/${account.id}`}
              aria-describedby={`${id}-meta ${id}-primary`}
              className="after:absolute after:inset-0 focus-visible:outline-none"
            >
              {account.nickname}
            </Link>
          </h3>
          <p
            id={`${id}-meta`}
            className="mt-px flex flex-wrap gap-x-2 text-[13px] leading-[1.125rem] text-muted-foreground"
          >
            {account.favorite && (
              <span className="inline-flex items-center gap-1 text-primary">
                <Star aria-hidden="true" className="size-3" />
                {t("favorite")}
              </span>
            )}
            <span className="[overflow-wrap:anywhere]">{place}</span>
            {!!summary?.pendingCount && (
              <span>
                {extras("pendingCount", { count: summary.pendingCount })}
              </span>
            )}
            {summary?.positions?.partial && (
              <span className="text-warning">{extras("positionsPartial")}</span>
            )}
            {withoutRate && (
              <span className="text-warning">{extras("noRateShort")}</span>
            )}
          </p>
        </div>
        <p
          id={`${id}-primary`}
          className="shrink-0 text-end text-base leading-5 font-semibold"
        >
          {foreign && summary?.presentation ? (
            <>
              <span className="sr-only">{extras("presentationLabel")}: </span>
              <MoneyValue value={summary.presentation} tone="auto" />
              <BalanceLine
                summary={summary}
                className="mt-px block text-[13px] leading-[1.125rem] font-normal text-muted-foreground!"
              />
            </>
          ) : (
            <BalanceLine summary={summary} />
          )}
        </p>
      </div>
      {action && (
        <div className="relative z-10 -mt-1 w-fit pb-2.5 ps-11.5">{action}</div>
      )}
    </li>
  );
}
