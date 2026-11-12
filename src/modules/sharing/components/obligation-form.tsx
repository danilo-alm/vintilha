"use client";
import { MoneyInput } from "@/components/ui/money-input";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { normalizeMoney } from "@/components/forms/resource-form";
import { Button } from "@/components/ui/button";
import { DateField } from "@/components/ui/date-field";
import { Field } from "@/components/ui/field";
import { FormDialogCancel, useFormDialog } from "@/components/ui/form-dialog";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";
import { me } from "../domain/sharing";
import { isPositive } from "@/modules/transactions/read-models/amounts";

const moneyPattern = /^(0|[1-9]\d{0,11})(\.\d{1,2})?$/;

/** The direction is explicit; the user only enters the other person's name. */
export function ObligationForm({
  today,
  people,
}: {
  today: string;
  people: string[];
}) {
  const t = useTranslations("Sharing");
  const router = useRouter();
  const dialog = useFormDialog();
  const { pending, error, send } = useMutation();
  const requestId = useRef(crypto.randomUUID());
  const [direction, setDirection] = useState<"receive" | "pay">("receive");
  const iReceive = direction === "receive";
  const [person, setPerson] = useState("");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today);
  const [bad, setBad] = useState<string[]>([]);
  const fieldError = (field: string) =>
    bad.includes(field) ? t("invalidField") : undefined;
  return (
    <form
      noValidate
      className="flex flex-col gap-3.5"
      onSubmit={async (event) => {
        event.preventDefault();
        const normalized = normalizeMoney(amount);
        const problems = [
          ...(!person.trim() ||
          person.trim() === me ||
          /[\u0000-\u001f\u007f]/u.test(person)
            ? ["person"]
            : []),
          ...(!moneyPattern.test(normalized) || !isPositive(normalized)
            ? ["amount"]
            : []),
          ...(!description.trim() ? ["description"] : []),
          ...(!/^\d{4}-\d{2}-\d{2}$/.test(date) ? ["date"] : []),
        ];
        setBad(problems);
        if (problems.length) {
          document.getElementById(`obligation-${problems[0]}`)?.focus();
          return;
        }
        const result = await send("/api/sharing/obligations", "POST", {
          requestId: requestId.current,
          debtor: iReceive ? person.trim() : me,
          creditor: iReceive ? me : person.trim(),
          description: description.trim(),
          amount: normalized,
          date,
        });
        if (!result) return;
        dialog?.complete(t("saved"));
        router.refresh();
      }}
    >
      <fieldset disabled={pending} className="contents">
        <SegmentedControl
          name="obligation-direction"
          aria-label={t("obligationDirection")}
          value={direction}
          onValueChange={setDirection}
          fill
          className="[&>label]:min-h-11 pointer-fine:[&>label]:min-h-8"
          options={[
            { value: "receive", label: t("willReceive") },
            { value: "pay", label: t("willPay") },
          ]}
        />
        <Field
          id="obligation-person"
          label={t(iReceive ? "whoOwesYou" : "whoYouOwe")}
          error={fieldError("person")}
        >
          <Input
            value={person}
            list="obligation-people"
            maxLength={80}
            autoComplete="off"
            placeholder={t("personName")}
            data-step-focus
            onChange={(event) => setPerson(event.target.value)}
          />
        </Field>
        <datalist id="obligation-people">
          {people.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
        <Field
          id="obligation-amount"
          label={t("amountLabel")}
          error={fieldError("amount")}
        >
          <MoneyInput
            currency="BRL"
            value={amount}
            className="min-h-14"
            inputClassName="text-2xl font-semibold tracking-tight"
            onValueChange={setAmount}
          />
        </Field>
        <div className="grid gap-3.5 sm:grid-cols-[minmax(0,1fr)_10rem]">
          <Field
            id="obligation-description"
            label={t("description")}
            error={fieldError("description")}
          >
            <Input
              value={description}
              maxLength={160}
              onChange={(event) => setDescription(event.target.value)}
            />
          </Field>
          <Field
            id="obligation-date"
            label={t("date")}
            error={fieldError("date")}
          >
            <DateField
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          </Field>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-divider pt-4">
          <FormDialogCancel />
          <Button type="submit" aria-busy={pending}>
            {pending ? t("saving") : t("createObligation")}
          </Button>
        </div>
      </fieldset>
      <MutationError error={error} reviewHref="/app/sharing" />
    </form>
  );
}
