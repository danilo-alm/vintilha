import { useTranslations } from "next-intl";
import {
  defaultLabelIcon,
  type LabelIconKey,
} from "@/modules/transactions/domain/label-icon";
import type { InvoiceLine } from "../read-models/invoice-page";

type Category = {
  id: string;
  name: string;
  type: "category" | "tag";
  icon: LabelIconKey | null;
};

/** What a line of a statement says about itself: its name, its category and what qualifies it. */
export function useInvoiceLineText(categories: readonly Category[]) {
  const t = useTranslations("Cards");
  const extras = useTranslations("CardsExtras");
  const ledger = useTranslations("LedgerFlow");
  return (line: InvoiceLine) => {
    const category = categories.find(({ id }) => id === line.categoryId);
    /** A purchase waits for a category; a fee or a refund has none to miss. */
    const missing = line.kind === "purchase" && !category;
    const kind = line.kind !== "purchase" && t(`kind_${line.kind}`);
    const name = line.description || t(`kind_${line.kind}`);
    return {
      name,
      missing,
      icon: category
        ? (category.icon ?? defaultLabelIcon(category.type))
        : missing
          ? ("uncategorized" as const)
          : ("finance" as const),
      classification:
        category?.name ?? (missing ? ledger("uncategorized") : kind || null),
      credit: !line.value.startsWith("-"),
      notes: [
        line.merchant && line.merchant !== name && line.merchant,
        kind && kind !== name && kind,
        line.obligation && extras("notConsumption"),
        line.of > 1 &&
          !line.obligation &&
          (line.whole
            ? t("inInstallments", { of: line.of })
            : t("installmentOf", { number: line.number, of: line.of })),
      ].filter((note): note is string => !!note),
    };
  };
}

/** Of an installment of an older purchase: which one it is, and how it is known. */
export function useInstallmentNote() {
  const t = useTranslations("Cards");
  const extras = useTranslations("CardsExtras");
  return (line: InvoiceLine) =>
    [
      t("installmentOf", { number: line.number, of: line.of }),
      line.merchant && line.merchant !== line.description && line.merchant,
      line.isolated && (line.linked ? extras("linkedTag") : t("isolatedTag")),
    ]
      .filter(Boolean)
      .join(", ");
}
