"use client";
import { notify } from "@/lib/notify";
import { MoneyInput } from "@/components/ui/money-input";
import { HelpPopover } from "@/components/ui/help-popover";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useHydrated } from "@/lib/use-hydrated";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useFormDialog } from "@/components/ui/form-dialog";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { DateField } from "@/components/ui/date-field";
import { focusFirstInvalid } from "@/lib/focus-first-invalid";

/** D-28: the informed balance is the one immediately before the movements of its date. */
export function BalanceReferenceForm({
  accountId,
  reference,
  today,
  currency = "BRL",
  calculated,
}: {
  accountId: string;
  /** The balance is informed in the account's own currency. */
  currency?: string;
  reference: {
    version: number;
    date: string;
    amount: string;
    note: string;
  } | null;
  today: string;
  /** An earlier opening balance worked out from the movements, to check and save. */
  calculated?: { date: string; amount: string };
}) {
  const t = useTranslations("Balances");
  const accountT = useTranslations("PersistentAccounts");
  const extras = useTranslations("AccountsExtras");
  const router = useRouter();
  const dialog = useFormDialog();
  const { pending, error, send } = useMutation();
  const ready = useHydrated();
  const [date, setDate] = useState(
    calculated?.date ?? reference?.date ?? today,
  );
  const [amount, setAmount] = useState(
    calculated?.amount ?? reference?.amount ?? "",
  );
  const [note, setNote] = useState(reference?.note ?? "");
  const [invalidAmount, setInvalidAmount] = useState(false);
  return (
    <form
      noValidate
      className="space-y-3.5"
      onSubmit={async (event) => {
        event.preventDefault();
        const normalized = amount.trim().replace(/\s/g, "").replace(",", ".");
        if (!/^-?\d{1,12}(\.\d{1,2})?$/.test(normalized)) {
          setInvalidAmount(true);
          focusFirstInvalid(event.currentTarget);
          return;
        }
        setInvalidAmount(false);
        const result = await send(`/api/accounts/${accountId}/balance`, "PUT", {
          version: reference?.version ?? null,
          date,
          amount: normalized,
          note,
        });
        if (result) {
          if (dialog) dialog.complete(t("saved"));
          else notify(t("saved"));
          router.refresh();
        }
      }}
    >
      <fieldset disabled={!ready || pending} className="space-y-3.5">
        <legend className="sr-only">{t("formTitle")}</legend>
        {calculated && (
          <p className="text-[13px] leading-5 text-muted-foreground">
            {t("calculatedNote")}
          </p>
        )}
        <Field
          id="reference-date"
          label={t("date")}
          help={<HelpPopover label={t("date")}>{t("dateHint")}</HelpPopover>}
        >
          <DateField
            required
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
        </Field>
        <Field
          id="reference-amount"
          label={
            currency === "BRL" ? t("amount") : extras("amountIn", { currency })
          }
          help={
            <HelpPopover
              label={
                currency === "BRL"
                  ? t("amount")
                  : extras("amountIn", { currency })
              }
            >
              {t("amountHint")}
            </HelpPopover>
          }
          error={invalidAmount && t("amountError")}
        >
          <MoneyInput
            currency={currency}
            allowNegative
            required
            value={amount}
            aria-invalid={invalidAmount}
            onValueChange={setAmount}
          />
        </Field>
        <Field id="reference-note" label={t("note")}>
          <Input
            maxLength={300}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </Field>
        <div className="action-row flex flex-wrap items-center justify-end gap-2 border-t border-divider pt-4">
          {dialog && (
            <Button variant="outline" onClick={dialog.close} disabled={pending}>
              {accountT("cancel")}
            </Button>
          )}
          <Button type="submit" aria-busy={pending}>
            {pending ? t("saving") : t("save")}
          </Button>
        </div>
      </fieldset>
      <MutationError error={error} reviewHref={`/app/accounts/${accountId}`} />
    </form>
  );
}
