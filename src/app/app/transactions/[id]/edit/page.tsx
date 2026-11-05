import { getTranslations } from "next-intl/server";
import { privateEntry, privatePage } from "@/entrypoints/application";
import { FormDialog } from "@/components/ui/form-dialog";
import { PageHeader } from "@/components/ui/page-header";
import { EntryForm } from "@/modules/transactions/components/entry-form";
import { pageQuery } from "@/modules/transactions/presentation/filters-query";
export default async function EditEntry({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const entry = await privateEntry((await params).id);
  const { accounts, ledger, cookie } = await privatePage();
  const t = await getTranslations("LedgerFlow");
  const query = pageQuery(await searchParams).toString();
  return (
    <div className="max-w-2xl">
      <PageHeader
        back={{
          href: `/app/transactions/${entry.id}${query ? `?${query}` : ""}`,
          label: entry.description,
        }}
        title={t("edit")}
      />
      <FormDialog
        title={t("edit")}
        triggerLabel={t("edit")}
        triggerIcon="pencil"
        size="lg"
        defaultOpen
        closeHref={`/app/transactions/${entry.id}${query ? `?${query}` : ""}`}
      >
        <EntryForm
          entry={entry}
          returnQuery={query}
          accounts={await accounts.list(cookie)}
          labels={await ledger.labels(cookie)}
        />
      </FormDialog>
    </div>
  );
}
