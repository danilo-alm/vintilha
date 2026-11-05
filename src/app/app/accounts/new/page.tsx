import { getTranslations } from "next-intl/server";
import { privatePage } from "@/entrypoints/application";
import { FormDialog } from "@/components/ui/form-dialog";
import { PageHeader } from "@/components/ui/page-header";
import { AccountForm } from "@/modules/accounts/components/account-form";
export default async function NewAccount() {
  await privatePage();
  const t = await getTranslations("PersistentAccounts");
  return (
    <div className="max-w-xl">
      <PageHeader
        back={{ href: "/app/accounts", label: t("back") }}
        title={t("new")}
      />
      <FormDialog
        title={t("new")}
        triggerLabel={t("new")}
        defaultOpen
        closeHref="/app/accounts"
      >
        <AccountForm basePath="/app" apiPath="/api" />
      </FormDialog>
    </div>
  );
}
