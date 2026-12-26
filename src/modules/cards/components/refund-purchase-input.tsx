"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { SuggestionInput } from "@/components/ui/suggestion-input";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import {
  matchingPurchases,
  type RefundablePurchase,
} from "../read-models/cards";

/**
 * The purchase a refund belongs to, found by name, day or amount. What is typed only searches: the
 * field goes back to the purchase in force when it is left without a choice.
 */
export function RefundPurchaseInput({
  purchases,
  value,
  onChoose,
}: {
  purchases: readonly RefundablePurchase[];
  value: string;
  onChoose: (id: string) => void;
}) {
  const t = useTranslations("CardsExtras");
  const cards = useTranslations("Cards");
  const [typed, setTyped] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const options = useMemo(
    () => matchingPurchases(purchases, typed ?? ""),
    [purchases, typed],
  );
  const chosen = purchases.find(({ id }) => id === value);
  return (
    <SuggestionInput
      value={typed ?? chosen?.label ?? ""}
      onValueChange={setTyped}
      options={options}
      open={open}
      onOpenChange={setOpen}
      optionKey={({ id }) => id}
      onChoose={({ id }) => {
        setTyped(null);
        onChoose(id);
      }}
      onFocus={(event) => event.currentTarget.select()}
      onClick={() => setOpen(true)}
      onBlur={() => setTyped(null)}
      placeholder={purchases.length ? t("refundSearch") : cards("noPurchases")}
      listLabel={cards("refundOf")}
      renderOption={({ label, available }) => (
        <span className="flex items-center justify-between gap-3 text-[13px] leading-5">
          <span className="min-w-0 [overflow-wrap:anywhere]">{label}</span>
          <MoneyValue className="shrink-0" value={available} />
        </span>
      )}
    >
      <p
        role="status"
        className="mt-1 text-xs leading-4 text-muted-foreground empty:hidden"
      >
        {typed && open && options.length === 0 ? t("refundSearchEmpty") : ""}
      </p>
    </SuggestionInput>
  );
}
