"use client";

import {
  MovementForm,
  type FormCard,
} from "@/modules/transactions/components/movement-form";
import { defaultLabelIcon } from "@/modules/transactions/domain/label-icon";

/** The same form, on one card: purchases, refunds and what the issuer charges. */
export function ChargeForm({
  card,
  categories,
  ...props
}: Pick<
  Parameters<typeof MovementForm>[0],
  "purchases" | "today" | "charge" | "refunded" | "refundFor"
> & {
  card: Omit<FormCard, "nickname">;
  categories: readonly { id: string; name: string }[];
}) {
  return (
    <MovementForm
      {...props}
      accounts={[]}
      card={{ ...card, nickname: "" }}
      labels={categories.map(({ id, name }) => ({
        id,
        name,
        type: "category",
        icon: defaultLabelIcon("category"),
        parentId: null,
      }))}
    />
  );
}
