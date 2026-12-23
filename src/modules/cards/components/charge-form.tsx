"use client";
import { notify } from "@/lib/notify";
import { MoneyInput } from "@/components/ui/money-input";
import { HelpPopover } from "@/components/ui/help-popover";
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
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { PayeeInput } from "@/modules/transactions/components/payee-input";
import { chargeAmountProblem } from "../domain/card";
import { isPositive } from "@/modules/transactions/read-models/amounts";
import {
  chargeKinds,
  suggestCycle,
  type Charge,
  type ChargeKind,
  type CardTerms,
} from "../domain/card";
import { Field, FieldError } from "@/components/ui/field";
import { fieldHint } from "@/components/ui/field-styles";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { DateField, MonthField } from "@/components/ui/date-field";
import { focusFirstInvalid } from "@/lib/focus-first-invalid";

export function ChargeForm({
  card,
  categories,
  purchases,
  today,
  charge,
  refunded,
}: {
  card: {
    id: string;
    closingDay: number;
    dueDay?: number;
    termsHistory?: CardTerms[];
  };
  categories: { id: string; name: string }[];
  /** `available` is what a refund may still credit to that purchase. */
  purchases: { id: string; label: string; available?: string }[];
  today: string;
  /** Correcting an existing record instead of creating one. */
  charge?: Omit<Charge, "requestId">;
  /** Already refunded from the purchase being corrected; the amount cannot go below it. */
  refunded?: string;
}) {
  const t = useTranslations("Cards");
  const extras = useTranslations("CardsExtras");
  const payees = useTranslations("Payees");
  const router = useRouter();
  const dialog = useFormDialog();
  const { pending, error, send } = useMutation();
  const ready = useHydrated();
  const requestId = useRef(crypto.randomUUID());
  const [kind, setKind] = useState<ChargeKind>(charge?.kind ?? "purchase");
  const [date, setDate] = useState(charge?.date ?? today);
  const [description, setDescription] = useState(charge?.description ?? "");
  const [merchant, setMerchant] = useState(charge?.merchant ?? "");
  const [amount, setAmount] = useState(charge?.amount ?? "");
  const [mode, setMode] = useState<"full" | "isolated">(
    charge?.installmentNumber ? "isolated" : "full",
  );
  const [installments, setInstallments] = useState(
    String(charge?.installments ?? 1),
  );
  const [number, setNumber] = useState(String(charge?.installmentNumber ?? 1));
  const [cycle, setCycle] = useState(
    charge?.firstCycle ?? suggestCycle(card, today),
  );
  const [cycleTouched, setCycleTouched] = useState(Boolean(charge));
  const [categoryId, setCategoryId] = useState(charge?.categoryId ?? "");
  /** Category that came with the chosen merchant. */
  const [payeeCategory, setPayeeCategory] = useState("");
  const [refundOf, setRefundOf] = useState(
    charge ? (charge.refundOf ?? "") : (purchases[0]?.id ?? ""),
  );
  const [problems, setProblems] = useState<string[]>([]);
  const refund = kind === "refund";
  const plan = kind === "purchase" || kind === "fee";
  const hasRefunds = isPositive(refunded);
  const refundLimit = refund
    ? purchases.find((p) => p.id === refundOf)?.available
    : undefined;
  // The kind stays on its side of the refund boundary, and a refunded purchase stays a purchase.
  const kindOptions = charge
    ? chargeKinds.filter((item) => (item === "refund") === refund)
    : chargeKinds;
  return (
    <div className="@container">
      <form
        noValidate
        className="grid gap-3.5 @md:grid-cols-2"
        onSubmit={async (event) => {
          event.preventDefault();
          const normalized = amount.trim().replace(/\s/g, "").replace(",", ".");
          const count = plan ? Number(installments) : 1;
          const bad = [
            !/^(0|[1-9]\d{0,11})(\.\d{1,2})?$/.test(normalized) ||
            Number(normalized) <= 0
              ? "amount"
              : null,
            !description.trim() ? "description" : null,
            !Number.isInteger(count) || count < 1 || count > 48
              ? "installments"
              : null,
            plan &&
            mode === "isolated" &&
            !(Number(number) >= 1 && Number(number) <= count)
              ? "number"
              : null,
            !/^\d{4}-(0[1-9]|1[0-2])$/.test(cycle) ? "cycle" : null,
            refund && !refundOf ? "refundOf" : null,
          ].filter(Boolean) as string[];
          if (!bad.includes("amount")) {
            const problem = chargeAmountProblem(normalized, {
              refunded: hasRefunds ? refunded : null,
              refundLimit,
            });
            if (problem) bad.push(problem);
          }
          setProblems(bad);
          if (bad.length) {
            focusFirstInvalid(event.currentTarget);
            return;
          }
          const details = {
            kind,
            date,
            description: description.trim(),
            merchant: merchant.trim(),
            amount: normalized,
            installments: count,
            installmentNumber:
              plan && mode === "isolated" ? Number(number) : null,
            firstCycle: cycle,
            categoryId: refund ? null : categoryId || null,
            refundOf: refund ? refundOf : null,
          };
          const result = charge
            ? await send(
                `/api/cards/${card.id}/charges/${charge.id}`,
                "PATCH",
                { version: charge.version, details },
              )
            : await send(`/api/cards/${card.id}/charges`, "POST", {
                requestId: requestId.current,
                details,
              });
          if (result) {
            requestId.current = crypto.randomUUID();
            if (!charge) {
              setDescription("");
              setMerchant("");
              setAmount("");
            }
            if (dialog) dialog.complete(t("chargeSaved"));
            else notify(t("chargeSaved"));
            router.refresh();
          }
        }}
      >
        <fieldset disabled={!ready || pending} className="contents">
          <legend className="sr-only">{t("chargeTitle")}</legend>
          <Field id="charge-kind" label={t("chargeKind")}>
            <Select
              value={kind}
              disabled={hasRefunds}
              onValueChange={(value) => setKind(value as ChargeKind)}
              options={kindOptions.map((item) => ({
                value: item,
                label: t(`kind_${item}`),
              }))}
            />
          </Field>
          <Field
            id="charge-date"
            label={refund ? t("creditDate") : t("purchaseDate")}
          >
            <DateField
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                if (!cycleTouched && e.target.value)
                  setCycle(suggestCycle(card, e.target.value));
              }}
            />
          </Field>
          <Field
            id="charge-description"
            label={t("description")}
            error={problems.includes("description") && t("descriptionError")}
            className="@md:col-span-2"
          >
            <Input
              maxLength={160}
              value={description}
              aria-invalid={problems.includes("description")}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>
          {!refund && (
            <Field id="charge-merchant" label={t("merchant")}>
              <PayeeInput
                value={merchant}
                onValueChange={setMerchant}
                onChoose={({ categories: { expense } }) => {
                  // Fills only what the person left empty, or what an earlier name had filled.
                  if (categoryId && categoryId !== payeeCategory) return;
                  const usual = categories.some(({ id }) => id === expense)
                    ? (expense ?? "")
                    : "";
                  setCategoryId(usual);
                  setPayeeCategory(usual);
                }}
              />
            </Field>
          )}
          {refund && (
            <Field
              id="charge-refund-of"
              label={t("refundOf")}
              error={problems.includes("refundOf") && extras("refundOfError")}
            >
              <Select
                value={refundOf}
                onValueChange={setRefundOf}
                options={
                  purchases.length
                    ? purchases.map((p) => ({ value: p.id, label: p.label }))
                    : [{ value: "", label: t("noPurchases") }]
                }
              />
            </Field>
          )}
          <div>
            <Field
              id="charge-amount"
              label={plan && mode === "full" ? t("totalAmount") : t("amount")}
            >
              <MoneyInput
                currency="BRL"
                value={amount}
                aria-invalid={problems.includes("amount")}
                onValueChange={setAmount}
              />
              {problems.includes("amount") && (
                <FieldError>{t("amountError")}</FieldError>
              )}
              {problems.includes("belowRefunded") && (
                <FieldError>{extras("belowRefundedError")}</FieldError>
              )}
              {problems.includes("aboveRefundable") && (
                <FieldError>
                  {extras("aboveRefundableError")}{" "}
                  <MoneyValue value={refundLimit!} />
                </FieldError>
              )}
            </Field>
            {hasRefunds && (
              <p className="mt-1 text-xs text-muted-foreground">
                {extras("alreadyRefunded")} <MoneyValue value={refunded!} />
              </p>
            )}
          </div>
          {plan && (
            <>
              <Field
                id="charge-mode"
                label={t("mode")}
                help={
                  <HelpPopover label={t("mode")}>
                    {t(mode === "full" ? "modeFullHint" : "modeIsolatedHint")}
                  </HelpPopover>
                }
              >
                <Select
                  value={mode}
                  onValueChange={(value) =>
                    setMode(value as "full" | "isolated")
                  }
                  options={[
                    { value: "full", label: t("modeFull") },
                    { value: "isolated", label: t("modeIsolated") },
                  ]}
                />
              </Field>
              <Field id="charge-installments" label={t("installments")}>
                <Input
                  inputMode="numeric"
                  value={installments}
                  aria-invalid={problems.includes("installments")}
                  onChange={(e) => setInstallments(e.target.value)}
                />
              </Field>
              {mode === "isolated" && (
                <Field id="charge-number" label={t("installmentNumber")}>
                  <Input
                    inputMode="numeric"
                    value={number}
                    aria-invalid={problems.includes("number")}
                    onChange={(e) => setNumber(e.target.value)}
                  />
                </Field>
              )}
            </>
          )}
          <Field
            id="charge-cycle"
            label={t("cycle")}
            help={
              <HelpPopover label={t("cycle")}>{t("cycleHint")}</HelpPopover>
            }
          >
            <MonthField
              value={cycle}
              aria-invalid={problems.includes("cycle")}
              onChange={(e) => {
                setCycle(e.target.value);
                setCycleTouched(true);
              }}
            />
          </Field>
          {!refund && (
            <Field id="charge-category" label={t("category")}>
              <Select
                value={categoryId}
                onValueChange={setCategoryId}
                options={[
                  { value: "", label: t("none") },
                  ...categories.map((c) => ({ value: c.id, label: c.name })),
                ]}
              />
              <p role="status" className={cn(fieldHint, "empty:hidden")}>
                {payeeCategory && categoryId === payeeCategory
                  ? payees("categoryFilled")
                  : ""}
              </p>
            </Field>
          )}
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-divider pt-4 @md:col-span-2">
            {dialog && (
              <Button
                variant="outline"
                onClick={dialog.close}
                disabled={pending}
              >
                {t("cancel")}
              </Button>
            )}
            <Button type="submit" aria-busy={pending}>
              {pending
                ? t("saving")
                : charge
                  ? extras("saveCharge")
                  : t("addCharge")}
            </Button>
          </div>
        </fieldset>
        <div className="@md:col-span-2">
          <MutationError error={error} reviewHref={`/app/cards/${card.id}`} />
        </div>
      </form>
    </div>
  );
}
