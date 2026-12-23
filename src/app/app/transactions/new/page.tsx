import { getTranslations } from "next-intl/server";
import { AccountsIcon } from "@/components/icons";
import { privatePage } from "@/entrypoints/application";
import { FormDialog } from "@/components/ui/form-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { EntryForm } from "@/modules/transactions/components/entry-form";
import { AccountForm } from "@/modules/accounts/components/account-form";
import { pageQuery } from "@/modules/transactions/presentation/filters-query";
export default async function NewEntry({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = pageQuery(await searchParams);
  const query = params.toString();
  const { accounts, ledger, cookie } = await privatePage();
  const t = await getTranslations("LedgerFlow");
  const a = await getTranslations("Areas");
  const list = await accounts.list(cookie);
  return (
    <div className="max-w-2xl">
      <PageHeader
        back={{
          href: `/app/transactions${query ? `?${query}` : ""}`,
          label: t("back"),
        }}
        title={t("new")}
      />
      {!list.length ? (
        <EmptyState
          icon={AccountsIcon}
          title={t("needAccount")}
          action={
            <FormDialog title={a("newAccount")} triggerLabel={a("newAccount")}>
              <AccountForm basePath="/app" apiPath="/api" />
            </FormDialog>
          }
        />
      ) : (
        <FormDialog
          title={t("new")}
          triggerLabel={t("new")}
          size="lg"
          defaultOpen
          closeHref={`/app/transactions${query ? `?${query}` : ""}`}
        >
          <EntryForm
            accounts={list}
            labels={await ledger.labels(cookie)}
            returnQuery={query}
            initialAccountId={params.get("accountId") ?? undefined}
          />
        </FormDialog>
      )}
    </div>
  );
}
