"use client";
import { HelpPopover } from "@/components/ui/help-popover";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { FormDialogCancel, useFormDialog } from "@/components/ui/form-dialog";
import { Select } from "@/components/ui/select";
import { useHydrated } from "@/lib/use-hydrated";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";
import { currencies, presentationCurrency } from "../domain/fx";
import { currencyLabel } from "./format";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { DateField } from "@/components/ui/date-field";
import { focusFirstInvalid } from "@/lib/focus-first-invalid";

/** BRL for one unit of the currency. Informing the same currency and date replaces the rate. */
export function RateForm({
  today,
  initialCurrency,
}: {
  today: string;
  initialCurrency?: string;
}) {
  const t = useTranslations("Exchange");
  const locale = useLocale();
  const router = useRouter();
  const dialog = useFormDialog();
  const ready = useHydrated();
  const { pending, error, send } = useMutation();
  const options = currencies.filter((code) => code !== presentationCurrency);
  const [currency, setCurrency] = useState<string>(
    options.find((code) => code === initialCurrency) ?? options[0]!,
  );
  const [date, setDate] = useState(today);
  const [rate, setRate] = useState("");
  const [source, setSource] = useState("");
  const [invalid, setInvalid] = useState<"rate" | "source" | null>(null);
  return (
    <form
      noValidate
      className="space-y-3.5"
      onSubmit={async (event) => {
        event.preventDefault();
        const normalized = rate.trim().replace(",", ".");
        if (
          !/^(0|[1-9]\d{0,8})(\.\d{1,8})?$/.test(normalized) ||
          /^0(\.0*)?$/.test(normalized)
        ) {
          setInvalid("rate");
          focusFirstInvalid(event.currentTarget);
          return;
        }
        if (!source.trim()) {
          setInvalid("source");
          focusFirstInvalid(event.currentTarget);
          return;
        }
        setInvalid(null);
        const saved = await send("/api/ledger/rates", "POST", {
          currency,
          date,
          rate: normalized,
          source: source.trim(),
        });
        if (!saved) return;
        dialog?.complete(t("saved"));
        // Opened from a "?currency=" link: a reload should not reopen the form.
        if (dialog && !dialog.preserveRoute)
          router.replace("/app/accounts/rates", { scroll: false });
        else router.refresh();
      }}
    >
      <fieldset disabled={!ready || pending} className="space-y-3.5">
        <legend className="sr-only">{t("setRate")}</legend>
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Field id="rate-currency" label={t("currency")}>
            <Select
              value={currency}
              onValueChange={setCurrency}
              options={options.map((code) => ({
                value: code,
                label: currencyLabel(code, locale),
              }))}
            />
          </Field>
          <Field
            id="rate-date"
            label={t("date")}
            help={<HelpPopover label={t("date")}>{t("dateHint")}</HelpPopover>}
          >
            <DateField
              required
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          </Field>
        </div>

        <Field
          id="rate-value"
          label={t("rate", { currency })}
          help={
            <HelpPopover label={t("rate", { currency })}>
              {t("rateHint")}
            </HelpPopover>
          }
          error={invalid === "rate" && t("rateError")}
        >
          <Input
            currency="BRL"
            inputMode="decimal"
            autoComplete="off"
            required
            value={rate}
            aria-invalid={invalid === "rate"}
            onChange={(event) => setRate(event.target.value)}
          />
        </Field>
        <Field
          id="rate-source"
          label={t("source")}
          help={
            <HelpPopover label={t("source")}>{t("sourceHint")}</HelpPopover>
          }
          error={invalid === "source" && t("sourceError")}
        >
          <Input
            required
            maxLength={120}
            value={source}
            aria-invalid={invalid === "source"}
            onChange={(event) => setSource(event.target.value)}
          />
        </Field>
        <MutationError error={error} reviewHref="/app/accounts/rates" />
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-divider pt-4">
          <FormDialogCancel />
          <Button type="submit" aria-busy={pending}>
            {t(pending ? "saving" : "save")}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
