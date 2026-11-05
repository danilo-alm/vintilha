import { getTranslations } from "next-intl/server";
import { privatePage } from "@/entrypoints/application";
import { FormDialog } from "@/components/ui/form-dialog";
import { PageHeader } from "@/components/ui/page-header";
import { CardForm } from "@/modules/cards/components/card-form";

export default async function NewCardPage() {
  const { accounts, cookie } = await privatePage();
  const t = await getTranslations("Cards");
  const list = (await accounts.list(cookie)).filter((a) => !a.archived);
  return (
    <div className="max-w-xl">
      <PageHeader
        back={{ href: "/app/cards", label: t("back") }}
        title={t("new")}
      />
      <FormDialog
        title={t("new")}
        triggerLabel={t("new")}
        size="lg"
        defaultOpen
        closeHref="/app/cards"
      >
        <CardForm accounts={list} />
      </FormDialog>
    </div>
  );
}
