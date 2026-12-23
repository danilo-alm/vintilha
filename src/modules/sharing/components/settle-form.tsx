"use client";
import { MoneyInput } from "@/components/ui/money-input";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { normalizeMoney } from "@/components/forms/resource-form";
import { Button } from "@/components/ui/button";
import {
  FormDialog,
  FormDialogCancel,
  useFormDialog,
} from "@/components/ui/form-dialog";
import { Select } from "@/components/ui/select";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";
import { Field } from "@/components/ui/field";
import { DateField } from "@/components/ui/date-field";
import {
  exceeds,
  isPositive,
} from "@/modules/transactions/read-models/amounts";

const pattern = /^(0|[1-9]\d{0,11})(\.\d{1,2})?$/;

function SettleFields({
  expenseId,
  open,
  initialPerson,
  accounts,
  today,
  iPaid,
}: {
  expenseId: string;
  open: { person: string; amount: string }[];
  initialPerson?: string;
  accounts: { id: string; nickname: string }[];
  today: string;
  iPaid: boolean;
}) {
  const t = useTranslations("Sharing");
  const router = useRouter();
  const dialog = useFormDialog();
  const { pending, error, send } = useMutation();
  const requestId = useRef(crypto.randomUUID());
  const first = open.find((o) => o.person === initialPerson) ?? open[0]!;
  const [person, setPerson] = useState(first.person);
  const [amount, setAmount] = useState(first.amount);
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [date, setDate] = useState(today);
  const [bad, setBad] = useState(false);
  const limit = open.find((o) => o.person === person)?.amount ?? "0";
  return (
    <form
      noValidate
      className="flex flex-col gap-3.5"
      onSubmit={async (event) => {
        event.preventDefault();
        const value = normalizeMoney(amount);
        // Decimal comparison only: the server decides again with the exact open amount.
        const invalid =
          !pattern.test(value) || !isPositive(value) || exceeds(value, limit);
        setBad(invalid);
        if (invalid) {
          document.getElementById(`settle-${expenseId}-amount`)?.focus();
          return;
        }
        const result = await send(`/api/sharing/${expenseId}/settle`, "POST", {
          requestId: requestId.current,
          person,
          amount: value,
          accountId,
          date,
        });
        if (!result) return;
        dialog?.complete(t("saved"));
        router.refresh();
      }}
    >
      <fieldset disabled={pending} className="contents">
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Field id={`settle-${expenseId}-person`} label={t("person")}>
            <Select
              value={person}
              onValueChange={(value) => {
                setPerson(value);
                setAmount(open.find((o) => o.person === value)?.amount ?? "");
              }}
              options={open.map((o) => ({ value: o.person, label: o.person }))}
            />
          </Field>
          <Field
            id={`settle-${expenseId}-amount`}
            label={t("amount")}
            error={bad ? t("invalidSettlement") : undefined}
            hint={
              <>
                {t("openLimit")}
                <MoneyValue value={limit} />
              </>
            }
          >
            <MoneyInput
              currency="BRL"
              value={amount}
              aria-invalid={bad}
              onValueChange={setAmount}
            />
          </Field>
          <Field id={`settle-${expenseId}-account`} label={t("account")}>
            <Select
              value={accountId}
              onValueChange={setAccountId}
              options={accounts.map((a) => ({
                value: a.id,
                label: a.nickname,
              }))}
            />
          </Field>
          <Field id={`settle-${expenseId}-date`} label={t("date")}>
            <DateField value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-divider pt-4">
          <FormDialogCancel />
          <Button type="submit" aria-busy={pending}>
            {pending ? t("saving") : t(iPaid ? "settleReceive" : "settlePay")}
          </Button>
        </div>
      </fieldset>
      <MutationError error={error} reviewHref="/app/sharing" />
    </form>
  );
}

/** Records one reimbursement: real money in an account, never income or a smaller expense. */
export function SettleAction(props: {
  expenseId: string;
  description: string;
  open: { person: string; amount: string }[];
  initialPerson?: string;
  accounts: { id: string; nickname: string }[];
  today: string;
  iPaid: boolean;
  variant?: "soft" | "ghost";
}) {
  const t = useTranslations("Sharing");
  return (
    <FormDialog
      title={`${t("settle")}: ${props.description}`}
      description={t(props.iPaid ? "settleNoteIn" : "settleNoteOut")}
      triggerLabel={t("settle")}
      triggerVariant={props.variant ?? "soft"}
      triggerSize="sm"
      triggerIcon="none"
    >
      {props.accounts.length > 0 ? (
        <SettleFields {...props} />
      ) : (
        <p className="text-[13px] text-muted-foreground">{t("needAccount")}</p>
      )}
    </FormDialog>
  );
}
