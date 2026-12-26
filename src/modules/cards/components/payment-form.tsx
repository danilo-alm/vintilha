"use client";
import { notify } from "@/lib/notify";
import { MoneyInput } from "@/components/ui/money-input";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useHydrated } from "@/lib/use-hydrated";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useFormDialog } from "@/components/ui/form-dialog";
import { Select } from "@/components/ui/select";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";
import { Field } from "@/components/ui/field";
import { DateField } from "@/components/ui/date-field";
import { focusFirstInvalid } from "@/lib/focus-first-invalid";

export function PaymentForm({
  cardId,
  cycle,
  outstanding,
  accounts,
  defaultAccountId,
  today,
  description,
}: {
  cardId: string;
  cycle: string;
  outstanding: string;
  accounts: { id: string; nickname: string }[];
  defaultAccountId: string | null;
  today: string;
  /** Names the outflow in the ledger, in the person's language. */
  description: string;
}) {
  const t = useTranslations("Cards");
  const router = useRouter();
  const dialog = useFormDialog();
  const { pending, error, send } = useMutation();
  const ready = useHydrated();
  const requestId = useRef(crypto.randomUUID());
  const [accountId, setAccountId] = useState(
    accounts.find((a) => a.id === defaultAccountId)?.id ??
      accounts[0]?.id ??
      "",
  );
  const [date, setDate] = useState(today);
  const [amount, setAmount] = useState(outstanding);
  const [invalid, setInvalid] = useState(false);
  const id = `pay-${cycle}`;
  if (accounts.length === 0)
    return (
      <p className="mt-2 text-sm text-muted-foreground">
        {t("payNeedsAccount")}
      </p>
    );
  return (
    <form
      noValidate
      className="@container grid gap-3"
      onSubmit={async (event) => {
        event.preventDefault();
        const normalized = amount.trim().replace(",", ".");
        if (
          !/^(0|[1-9]\d{0,11})(\.\d{1,2})?$/.test(normalized) ||
          Number(normalized) <= 0
        ) {
          setInvalid(true);
          focusFirstInvalid(event.currentTarget);
          return;
        }
        setInvalid(false);
        const result = await send(`/api/cards/${cardId}/payments`, "POST", {
          requestId: requestId.current,
          cycle,
          accountId,
          date,
          amount: normalized,
          description,
        });
        if (result) {
          requestId.current = crypto.randomUUID();
          if (dialog) dialog.complete(t("paySaved"));
          else notify(t("paySaved"));
          router.refresh();
        }
      }}
    >
      <fieldset
        disabled={!ready || pending}
        className="grid gap-3 @md:grid-cols-2"
      >
        <legend className="sr-only">{t("payTitle", { cycle })}</legend>
        <Field
          id={`${id}-account`}
          label={t("payAccountShort")}
          className="@md:col-span-2"
        >
          <Select
            value={accountId}
            onValueChange={setAccountId}
            options={accounts.map((a) => ({ value: a.id, label: a.nickname }))}
          />
        </Field>
        <Field id={`${id}-date`} label={t("payDate")}>
          <DateField value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field id={`${id}-amount`} label={t("payAmount")}>
          <MoneyInput
            currency="BRL"
            value={amount}
            aria-invalid={invalid}
            onValueChange={setAmount}
          />
        </Field>
        <div className="action-row flex flex-wrap items-center justify-end gap-2 border-t border-divider pt-4 @md:col-span-2">
          {dialog && (
            <Button variant="outline" onClick={dialog.close} disabled={pending}>
              {t("cancel")}
            </Button>
          )}
          <Button type="submit" aria-busy={pending}>
            {t(pending ? "saving" : "pay")}
          </Button>
        </div>
      </fieldset>
      <div>
        {invalid && (
          <p role="alert" className="text-sm text-danger">
            {t("amountError")}
          </p>
        )}
        <MutationError error={error} reviewHref={`/app/cards/${cardId}`} />
      </div>
    </form>
  );
}
