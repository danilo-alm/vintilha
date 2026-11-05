import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { MoneyValue } from "@/modules/transactions/components/money-value";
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

export async function AccountCard({
  account,
  summary,
}: {
  account: AccountView;
  summary?: BalanceSummary;
}) {
  const t = await getTranslations("PersistentAccounts");
  const b = await getTranslations("Balances");
  const extras = await getTranslations("AccountsExtras");
  const format = await getFormatter();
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
        subtitle={
          <>
            {institution?.name ?? t("noInstitution")} · {t(account.type)}
            {account.maskedIdentifier &&
              ` · ${extras("identifierShort", { value: account.maskedIdentifier })}`}
            {foreign && ` · ${account.currency}`}
          </>
        }
        accent={institution?.accent}
        secondaryAccent={institution?.secondaryAccent}
        logo={institution?.logo}
        badges={
          account.favorite ? (
            <span className="inline-flex text-amber" title={t("favorite")}>
              <Star aria-hidden="true" className="size-3.5 fill-current" />
              <span className="sr-only">{t("favorite")}</span>
            </span>
          ) : undefined
        }
        primary={
          <>
            <p className="text-xs text-muted-foreground">{b("title")}</p>
            <p className="mt-0.5 text-2xl leading-8 font-semibold tracking-tight [overflow-wrap:anywhere]">
              <BalanceLine summary={summary} className="whitespace-normal!" />
            </p>
            {foreign && summary?.presentation && (
              <p className="mt-0.5 text-xs leading-4 text-muted-foreground">
                {extras("presentationLabel")}:{" "}
                <MoneyValue
                  value={summary.presentation}
                  className="whitespace-normal!"
                />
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
          summary?.latestMovement || summary?.pendingCount ? (
            <div className="space-y-0.5">
              {summary.latestMovement && (
                <p>
                  {b("latest")}:{" "}
                  {format.dateTime(
                    new Date(`${summary.latestMovement}T12:00:00Z`),
                    { dateStyle: "medium", timeZone: "UTC" },
                  )}
                </p>
              )}
              {summary.pendingCount > 0 && (
                <p>
                  {b("pending")}: {summary.pendingCount} ·{" "}
                  <MoneyValue
                    value={summary.pendingAmount}
                    currency={account.currency}
                    className="whitespace-normal!"
                  />
                </p>
              )}
            </div>
          ) : undefined
        }
        action={
          !summary?.reference ? (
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
