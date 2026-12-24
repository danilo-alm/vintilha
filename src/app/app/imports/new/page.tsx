import { getTranslations } from "next-intl/server";
import { privatePage } from "@/entrypoints/application";
import { PageHeader } from "@/components/ui/page-header";
import { todayInBrazil } from "@/lib/brazil-date";
import { currentCycle } from "@/modules/cards/domain/card";
import { ImportWizard } from "@/modules/imports/components/import-wizard";
import type { Destination } from "@/modules/imports/components/wizard-types";
import { findInstitution } from "@/modules/institutions/catalog";

export default async function NewImportPage({
  searchParams,
}: {
  searchParams: Promise<{ target?: string; id?: string; cycle?: string }>;
}) {
  const query = await searchParams;
  const { accounts, cards, imports, cookie } = await privatePage();
  const [accountList, cardList, layouts] = await Promise.all([
    accounts.list(cookie),
    cards.list(cookie),
    imports.layouts(cookie),
  ]);
  const t = await getTranslations("Imports");
  const a = await getTranslations("PersistentAccounts");
  const today = todayInBrazil();
  const identity = (institutionId: string | null) => {
    const institution = findInstitution(institutionId);
    return {
      institution: institution?.name ?? "",
      logo: institution?.logo,
      accent: institution?.accent,
      secondaryAccent: institution?.secondaryAccent,
    };
  };
  const active = accountList
    .filter((account) => !account.archived)
    .sort((x, y) => Number(y.favorite) - Number(x.favorite));
  const toAccount = (account: (typeof active)[number]): Destination => {
    const { institution, ...mark } = identity(account.institutionId);
    return {
      id: account.id,
      label: account.nickname,
      hint: institution || a(account.type),
      currency: account.currency,
      ...mark,
    };
  };
  const destinations = {
    account: active.map(toAccount),
    operations: active
      .filter((account) => account.type === "investment")
      .map(toAccount),
    card: cardList
      .filter((card) => !card.archived)
      .map((card): Destination => {
        const { institution, ...mark } = identity(card.institutionId);
        return {
          id: card.id,
          label: card.nickname,
          hint: card.last4 ? `•••• ${card.last4}` : institution,
          currency: card.currency,
          currentCycle: currentCycle(card, today),
          ...mark,
        };
      }),
  };
  const kind =
    query.target === "card" || query.target === "operations"
      ? query.target
      : "account";
  const known = destinations[kind].some((item) => item.id === query.id);
  return (
    <>
      <PageHeader
        title={t("newImport")}
        description={t("wizardDescription")}
        back={{ href: "/app/imports", label: t("pageTitle") }}
      />
      <ImportWizard
        accounts={destinations.account}
        cards={destinations.card}
        brokers={destinations.operations}
        layouts={layouts}
        initial={{
          kind,
          ids: known && query.id ? { [kind]: query.id } : {},
          cycle:
            kind === "card" &&
            /^\d{4}-(0[1-9]|1[0-2])$/u.test(query.cycle ?? "")
              ? query.cycle!
              : null,
        }}
      />
    </>
  );
}
