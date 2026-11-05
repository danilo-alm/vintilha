import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { privatePage } from "@/entrypoints/application";
import { FormDialog } from "@/components/ui/form-dialog";
import { PageHeader } from "@/components/ui/page-header";
import { isApplicationFailure } from "@/modules/access/application/access";
import { CardForm } from "@/modules/cards/components/card-form";

export default async function EditCardPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { cards, accounts, cookie } = await privatePage();
  const t = await getTranslations("Cards");
  let view;
  try {
    view = await cards.invoices(cookie, id);
  } catch (error) {
    if (isApplicationFailure(error) && error.code === "notFound") notFound();
    throw error;
  }
  const { card, invoices, today } = view;
  const list = (await accounts.list(cookie)).filter((a) => !a.archived);
  return (
    <div className="max-w-xl">
      <PageHeader
        back={{ href: `/app/cards/${id}`, label: t("back") }}
        title={t("edit")}
      />
      <FormDialog
        title={t("edit")}
        triggerLabel={t("edit")}
        triggerIcon="pencil"
        size="lg"
        defaultOpen
        closeHref={`/app/cards/${id}`}
      >
        <CardForm
          card={card}
          accounts={list}
          cycles={invoices.map((invoice) => invoice.cycle)}
          today={today}
        />
      </FormDialog>
    </div>
  );
}
