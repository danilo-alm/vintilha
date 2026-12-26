"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { ChevronRight } from "lucide-react";
import { CategoriesIcon } from "@/components/icons";
import { EmptyState } from "@/components/ui/empty-state";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import type { Charge } from "../domain/card";

/** What the card has in the chosen category, each line leading to its purchase. */
export function CategoryPurchases({
  cardId,
  charges,
}: {
  cardId: string;
  charges: readonly Pick<
    Charge,
    | "id"
    | "kind"
    | "description"
    | "date"
    | "amount"
    | "installments"
    | "installmentNumber"
  >[];
}) {
  const t = useTranslations("Cards");
  const extras = useTranslations("CardsExtras");
  const format = useFormatter();
  if (!charges.length)
    return (
      <EmptyState
        icon={CategoriesIcon}
        heading="p"
        title={extras("noCategoryPurchases")}
      />
    );
  return (
    <ul className="rows rounded-xl border border-outline bg-card text-[13px] leading-5">
      {charges.map((charge) => (
        <li key={charge.id}>
          <Link
            href={`/app/cards/${cardId}/charges/${charge.id}`}
            className="group/row flex min-h-11 items-center gap-3 px-4 py-2 hover:bg-subtle"
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">
                {charge.description}
              </span>
              <span className="block text-xs leading-4 text-muted-foreground">
                {[
                  format.dateTime(new Date(`${charge.date}T12:00:00Z`), {
                    dateStyle: "medium",
                    timeZone: "UTC",
                  }),
                  charge.kind !== "purchase" && t(`kind_${charge.kind}`),
                  charge.installments > 1 &&
                    (charge.installmentNumber === null
                      ? `${charge.installments}×`
                      : `${charge.installmentNumber}/${charge.installments}`),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </span>
            <MoneyValue value={charge.amount} />
            <ChevronRight
              aria-hidden="true"
              className="size-3.5 shrink-0 text-muted-foreground"
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}
