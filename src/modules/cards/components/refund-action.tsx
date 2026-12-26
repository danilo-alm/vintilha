"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { FormDialog, useFormDialog } from "@/components/ui/form-dialog";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import type { Charge } from "../domain/card";
import {
  linkableCredits,
  refundLinkDetails,
  type RefundablePurchase,
} from "../read-models/cards";
import { ChargeForm } from "./charge-form";

type Item = Omit<Charge, "requestId">;

/** A credit the bank already sent only needs its purchase: recording it again would count twice. */
function CreditList({
  cardId,
  purchase,
  credits,
  day,
}: {
  cardId: string;
  purchase: Item;
  credits: readonly Item[];
  day: (date: string) => string;
}) {
  const t = useTranslations("CardsExtras");
  const router = useRouter();
  const dialog = useFormDialog();
  const { pending, error, send } = useMutation();
  return (
    <section aria-labelledby="refund-credits" className="mb-5">
      <h3 id="refund-credits" className="text-sm leading-5 font-semibold">
        {t("refundCredits")}
      </h3>
      <p className="mt-0.5 text-xs leading-4 text-muted-foreground">
        {t("refundCreditsNote")}
      </p>
      <ul className="mt-1.5 divide-y divide-divider border-y border-divider text-[13px] leading-5">
        {credits.map((credit) => (
          <li key={credit.id} className="flex items-center gap-3 py-2">
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
              {credit.description}
              <span className="block text-xs leading-4 text-muted-foreground">
                {day(credit.date)}
              </span>
            </span>
            <MoneyValue className="shrink-0" value={credit.amount} />
            <Button
              size="sm"
              variant="soft"
              disabled={pending}
              aria-busy={pending}
              aria-label={t("refundLinkNamed", {
                name: credit.description,
                date: day(credit.date),
              })}
              onClick={async () => {
                const done = await send(
                  `/api/cards/${cardId}/charges/${credit.id}`,
                  "PATCH",
                  {
                    version: credit.version,
                    details: refundLinkDetails(credit, purchase.id),
                  },
                );
                if (!done) return;
                dialog?.complete(t("refundLinked"));
                router.refresh();
              }}
            >
              {t("refundLink")}
            </Button>
          </li>
        ))}
      </ul>
      <MutationError
        error={error}
        reviewHref={`/app/cards/${cardId}/charges/${purchase.id}`}
      />
      <h3 className="mt-5 text-sm leading-5 font-semibold">{t("refundNew")}</h3>
    </section>
  );
}

/** Refunds the purchase on the screen: what is left of it is already filled in. */
export function RefundAction({
  purchase,
  charges,
  refundable,
  day,
  ...form
}: Pick<Parameters<typeof ChargeForm>[0], "card" | "categories" | "today"> & {
  purchase: Item;
  charges: readonly Item[];
  refundable: RefundablePurchase;
  day: (date: string) => string;
}) {
  const t = useTranslations("CardsExtras");
  const credits = linkableCredits(charges, purchase);
  return (
    <FormDialog
      title={t("refundTitle")}
      triggerLabel={t("refundAction")}
      triggerShort={t("refundShort")}
      description={t("refundNote")}
      triggerVariant="outline"
      triggerIcon="none"
    >
      {credits.length > 0 && (
        <CreditList
          cardId={form.card.id}
          purchase={purchase}
          credits={credits}
          day={day}
        />
      )}
      <ChargeForm
        {...form}
        purchases={[refundable]}
        refundFor={{
          id: purchase.id,
          amount: refundable.available,
          description: t("refundOfName", { name: purchase.description })
            .slice(0, 160)
            .trim(),
        }}
      />
    </FormDialog>
  );
}
