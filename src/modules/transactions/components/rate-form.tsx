"use client";

import { HelpPopover } from "@/components/ui/help-popover";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useFormDialog } from "@/components/ui/form-dialog";
import { Select } from "@/components/ui/select";
import { normalizeAmount } from "../read-models/split-balance";
import { MutationError, useMutation } from "./mutation";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { DateField } from "@/components/ui/date-field";

/** A manual quotation is the next step when a foreign movement has no known rate. */
export function RateForm({
  currencies,
  date,
}: {
  currencies: string[];
  date: string;
}) {
  const x = useTranslations("LedgerExtras");
  const dialog = useFormDialog();
  const router = useRouter();
  const mutation = useMutation();
  const [currency, setCurrency] = useState(currencies[0] ?? "USD");
  const rateField = useRef<HTMLInputElement>(null);
  const [invalid, setInvalid] = useState(false);
  return (
    <form
      noValidate
      className="space-y-3.5"
      onSubmit={async (event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const rate = normalizeAmount(String(data.get("rate") ?? ""));
        if (
          !/^(0|[1-9]\d{0,8})(\.\d{1,8})?$/.test(rate) ||
          !/[1-9]/.test(rate)
        ) {
          setInvalid(true);
          rateField.current?.focus();
          return;
        }
        setInvalid(false);
        const result = await mutation.send("/api/ledger/rates", "POST", {
          currency,
          date: data.get("date"),
          rate,
          source: String(data.get("source") ?? "").trim() || x("rateManual"),
        });
        if (result) {
          dialog?.complete();
          router.refresh();
        }
      }}
    >
      <div className="grid gap-3.5 sm:grid-cols-2">
        <Field id="rate-currency" label={x("rateCurrency")}>
          <Select
            value={currency}
            onValueChange={setCurrency}
            options={currencies.map((code) => ({ value: code, label: code }))}
          />
        </Field>
        <Field id="rate-date" label={x("rateDate")}>
          <DateField name="date" required defaultValue={date} />
        </Field>
        <Field
          id="rate-value"
          label={x("rateValue", { currency })}
          help={
            <HelpPopover label={x("rateValue", { currency })}>
              {x("rateNote")}
            </HelpPopover>
          }
          error={invalid && x("rateInvalid")}
        >
          <Input
            ref={rateField}
            currency="BRL"

            name="rate"
            inputMode="decimal"
            autoComplete="off"
            aria-invalid={invalid}
          />
        </Field>
        <Field id="rate-source" label={x("rateSource")}>
          <Input
            name="source"
            maxLength={120}
            autoComplete="off"
            placeholder={x("rateManual")}
          />
        </Field>
      </div>
      <MutationError error={mutation.error} />
      <div className="flex flex-wrap justify-end gap-2 border-t border-divider pt-3.5">
        <Button
          variant="outline"
          disabled={mutation.pending}
          onClick={dialog?.close}
        >
          {x("cancel")}
        </Button>
        <Button
          type="submit"
          disabled={mutation.pending}
          aria-busy={mutation.pending}
        >
          {x("rateSave")}
        </Button>
      </div>
    </form>
  );
}
