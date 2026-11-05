import { getTranslations } from "next-intl/server";
import { privateAccount } from "@/entrypoints/application";
import { FormDialog } from "@/components/ui/form-dialog";
import { PageHeader } from "@/components/ui/page-header";
import { AccountForm } from "@/modules/accounts/components/account-form";
export default async function EditAccount({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const account = await privateAccount((await params).id),
    t = await getTranslations("PersistentAccounts");
  return (
    <div className="max-w-xl">
      <PageHeader
        back={{ href: `/app/accounts/${account.id}`, label: account.nickname }}
        title={t("edit")}
      />
      <FormDialog
        title={t("edit")}
        triggerLabel={t("edit")}
        triggerIcon="pencil"
        defaultOpen
        closeHref={`/app/accounts/${account.id}`}
      >
        <AccountForm account={account} basePath="/app" apiPath="/api" />
      </FormDialog>
    </div>
  );
}
