"use client";
import { useEffect, useId, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Money } from "@/modules/transactions/domain/ledger";
import { normalizeMoney } from "@/components/forms/resource-form";
import { Button } from "@/components/ui/button";
import { DateField } from "@/components/ui/date-field";
import { Field } from "@/components/ui/field";
import { fieldLabel } from "@/components/ui/field-styles";
import { FormDialogCancel, useFormDialog } from "@/components/ui/form-dialog";
import { HelpPopover } from "@/components/ui/help-popover";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { Notice } from "@/components/ui/notice";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select } from "@/components/ui/select";
import { moneyDecimalSeparator } from "@/lib/money-input";
import { useHydrated } from "@/lib/use-hydrated";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";
import {
  operationTypes,
  unitPriceOf,
  type Operation,
} from "../domain/performance";
import type { Quote } from "../domain/portfolio";

/** A quote day the form knows about, to warn before saving that it will be kept. */
export type QuoteDay = Pick<Quote, "date" | "price" | "nature">;

type PriceMode = "unit" | "total";
type Values = {
  type: (typeof operationTypes)[number];
  accountId: string;
  date: string;
  quantity: string;
  unitPrice: string;
  grossTotal: string;
  costs: string;
  note: string;
};
/** The delayed market price offered as the starting value of a new operation. */
type Reference =
  | { status: "off" | "loading" | "none" }
  | { status: "found"; price: string; marketTime: string; stale: boolean };
type SavedOperation = {
  operation: {
    quote:
      | null
      | { outcome: "recorded"; date: string; price: string }
      | { outcome: "kept"; date: string };
  };
};

const money = /^(0|[1-9]\d{0,11})(\.\d{1,2})?$/;
const quantityPattern = /^(0|[1-9]\d{0,11})(\.\d{1,8})?$/;
const pricePattern = /^(0|[1-9]\d{0,11})(\.\d{1,6})?$/;
const positive = (value: string) => /[1-9]/.test(value);
const validPrice = (value: string) =>
  pricePattern.test(value) && positive(value);
const validQuantity = (value: string) =>
  quantityPattern.test(value) && positive(value);
/** The market figure as a storable unit price: six places at most, never zero. */
function referencePrice(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  try {
    const value = new Money(raw)
      .toDecimalPlaces(6, Money.ROUND_HALF_EVEN)
      .toFixed();
    return validPrice(value) ? value : null;
  } catch {
    return null;
  }
}
function sameAmount(a: string, b: string) {
  try {
    return new Money(normalizeMoney(a)).eq(b);
  } catch {
    return false;
  }
}

/**
 * Buy or sell of one asset. A new operation starts from the delayed market price when there is
 * one, as an editable suggestion; only a price the person typed becomes their quote for the day.
 * A buy can be entered by its traded total, from which the server derives the unit price.
 */
export function OperationForm({
  assetId,
  accounts,
  today,
  operation,
  quotes,
  marketEnabled,
}: {
  assetId: string;
  accounts: { id: string; nickname: string }[];
  today: string;
  operation?: Operation;
  /** The asset's quotes; a day listed here keeps its quote when the operation is saved. */
  quotes: QuoteDay[];
  /** The asset has a public market price to suggest (configured, eligible, not archived). */
  marketEnabled: boolean;
}) {
  const t = useTranslations("Investments");
  const extras = useTranslations("InvestmentsExtras");
  const locale = useLocale();
  const router = useRouter();
  const dialog = useFormDialog();
  const ready = useHydrated();
  const { pending, error, send } = useMutation();
  const id = `operation-${operation?.id ?? "new"}`;
  const modeLabel = useId();
  const decimalSeparator = moneyDecimalSeparator(locale);
  const initial: Values = {
    type: operation?.type ?? "buy",
    accountId: operation?.accountId ?? accounts[0]?.id ?? "",
    date: operation?.date ?? today,
    quantity: operation?.quantity ?? "",
    unitPrice: operation?.grossTotal
      ? ""
      : (operation?.unitPrice ?? "").replace(".", decimalSeparator),
    grossTotal: operation?.grossTotal ?? "",
    costs: operation?.costs ?? "0",
    note: operation?.note ?? "",
  };
  const [values, setValues] = useState<Values>(initial);
  const [priceMode, setPriceMode] = useState<PriceMode>(
    operation?.grossTotal ? "total" : "unit",
  );
  // Whether the person typed the unit price; the suggestion alone is not their statement.
  const [unitTyped, setUnitTyped] = useState(false);
  const [bad, setBad] = useState<(keyof Values)[]>([]);
  const suggest = !operation && marketEnabled;
  const [reference, setReference] = useState<Reference>({
    status: suggest ? "loading" : "off",
  });
  const set = <K extends keyof Values>(name: K, value: Values[K]) =>
    setValues((current) => ({ ...current, [name]: value }));

  useEffect(() => {
    if (!suggest) return;
    const controller = new AbortController();
    (async () => {
      try {
        const response = await fetch(
          `/api/investments/assets/${assetId}/market?view=quote`,
          { signal: controller.signal },
        );
        if (!response.ok) throw new Error("market");
        const view = await response.json();
        if (controller.signal.aborted) return;
        const quote = view?.eligible ? view.quote : null;
        const price =
          quote?.status === "found" && quote.quote?.currency === "BRL"
            ? referencePrice(quote.quote.price)
            : null;
        const marketTime = quote?.quote?.marketTime;
        if (
          !price ||
          typeof marketTime !== "string" ||
          Number.isNaN(Date.parse(marketTime))
        ) {
          setReference({ status: "none" });
          return;
        }
        setReference({
          status: "found",
          price,
          marketTime,
          stale: quote.stale === true,
        });
      } catch {
        if (!controller.signal.aborted) setReference({ status: "none" });
      }
    })();
    return () => controller.abort();
  }, [assetId, suggest]);

  const mode: PriceMode = values.type === "buy" ? priceMode : "unit";
  const quantity = normalizeMoney(values.quantity);
  // Once the person types, their input wins even if the reference arrives later.
  const suggestionKept = !unitTyped && reference.status === "found";
  const displayedUnit = suggestionKept
    ? reference.price.replace(".", decimalSeparator)
    : values.unitPrice;
  const unitPrice = normalizeMoney(displayedUnit);
  const grossTotal = normalizeMoney(values.grossTotal);
  const derived =
    mode === "total" && validQuantity(quantity) && money.test(grossTotal)
      ? unitPriceOf(grossTotal, quantity)
      : null;
  const recordQuote =
    mode === "total"
      ? !operation?.grossTotal ||
        !sameAmount(grossTotal, operation.grossTotal) ||
        (derived !== null && !sameAmount(derived, operation.unitPrice))
      : unitTyped;
  /** The unit price a quote would take, once the typed figures are valid. */
  const quotePrice =
    mode === "total"
      ? derived && validPrice(derived)
        ? derived
        : null
      : validPrice(unitPrice)
        ? unitPrice.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "")
        : null;
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(values.date);
  const existing = validDate
    ? quotes.find((quote) => quote.date === values.date)
    : undefined;
  const dayLabel = (date: string) =>
    new Intl.DateTimeFormat(locale, {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(`${date}T12:00:00Z`));
  const momentLabel = (instant: string) =>
    new Intl.DateTimeFormat(locale, {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "America/Sao_Paulo",
    }).format(new Date(instant));

  function problems(): (keyof Values)[] {
    const found: (keyof Values)[] = [];
    if (!values.accountId) found.push("accountId");
    if (!validDate) found.push("date");
    if (!validQuantity(quantity)) found.push("quantity");
    if (mode === "total") {
      if (
        !money.test(grossTotal) ||
        !positive(grossTotal) ||
        (derived !== null && !validPrice(derived))
      )
        found.push("grossTotal");
    } else if (!validPrice(unitPrice)) found.push("unitPrice");
    if (!money.test(normalizeMoney(values.costs))) found.push("costs");
    if (values.note.length > 300) found.push("note");
    return found;
  }

  const referenceHint =
    reference.status === "found" ? (
      <>
        {suggestionKept && mode === "unit"
          ? `${extras("marketReference", { when: momentLabel(reference.marketTime) })}. ${extras("marketReferenceAdjust")}`
          : extras.rich("marketReferencePrice", {
              price: () => <MoneyValue value={reference.price} />,
              when: momentLabel(reference.marketTime),
            })}
        {reference.stale && ` ${extras("marketReferenceCached")}`}
      </>
    ) : null;
  let priceHint: ReactNode = null;
  if (mode === "total") {
    priceHint =
      derived === null ? (
        extras("derivedNeedsInputs")
      ) : validPrice(derived) ? (
        extras.rich("derivedUnitPrice", {
          price: () => <MoneyValue value={derived} />,
        })
      ) : (
        <span className="text-warning">
          {extras(positive(derived) ? "derivedTooLarge" : "derivedTooSmall")}
        </span>
      );
  } else if (reference.status === "loading")
    priceHint = extras("marketReferenceLoading");
  else if (referenceHint) priceHint = referenceHint;
  else if (reference.status === "none" || !operation)
    priceHint = extras("priceFromNote");

  const preview =
    recordQuote && quotePrice && validDate ? (
      existing ? (
        <Notice tone="warning" role="note">
          {extras.rich("quoteWillKeep", {
            date: dayLabel(values.date),
            nature: t(`nature_${existing.nature}`),
            price: () => <MoneyValue value={existing.price} />,
          })}
        </Notice>
      ) : (
        <Notice role="note">
          {extras.rich("quoteWillRecord", {
            date: dayLabel(values.date),
            price: () => <MoneyValue value={quotePrice} />,
          })}
        </Notice>
      )
    ) : null;

  const invalid = (name: keyof Values) =>
    bad.includes(name) && t("invalidField");
  return (
    <div className="@container">
      <form
        noValidate
        className="mt-2 grid gap-3.5 @md:grid-cols-2"
        onSubmit={async (event) => {
          event.preventDefault();
          const found = problems();
          setBad(found);
          if (found.length) {
            document.getElementById(`${id}-${found[0]}`)?.focus();
            return;
          }
          const details = {
            assetId,
            accountId: values.accountId,
            type: values.type,
            date: values.date,
            quantity,
            unitPrice: mode === "unit" ? unitPrice : null,
            grossTotal: mode === "total" ? grossTotal : null,
            costs: normalizeMoney(values.costs),
            note: values.note.trim(),
            recordQuote,
          };
          const result = (await send(
            operation
              ? `/api/investments/operations/${operation.id}`
              : "/api/investments/operations",
            operation ? "PATCH" : "POST",
            operation ? { version: operation.version, details } : details,
          )) as SavedOperation | null;
          if (!result) return;
          const quote = result.operation?.quote ?? null;
          if (!operation) {
            setValues(initial);
            setPriceMode("unit");
            setUnitTyped(false);
          }
          dialog?.complete(
            quote?.outcome === "recorded"
              ? extras("operationSavedQuoteRecorded", {
                  date: dayLabel(quote.date),
                })
              : quote?.outcome === "kept"
                ? extras("operationSavedQuoteKept", {
                    date: dayLabel(quote.date),
                  })
                : t("saved"),
          );
          router.refresh();
        }}
      >
        <fieldset disabled={!ready || pending} className="contents">
          <Field
            id={`${id}-type`}
            label={extras("operationType")}
            className="min-w-0"
          >
            <Select
              value={values.type}
              onValueChange={(value) => set("type", value as Values["type"])}
              options={operationTypes.map((type) => ({
                value: type,
                label: extras(`op_${type}`),
              }))}
            />
          </Field>
          <Field
            id={`${id}-accountId`}
            label={t("brokerAccount")}
            error={invalid("accountId")}
          >
            <Select
              value={values.accountId}
              onValueChange={(value) => set("accountId", value)}
              options={accounts.map((a) => ({
                value: a.id,
                label: a.nickname,
              }))}
            />
          </Field>
          <Field
            id={`${id}-date`}
            label={extras("operationDate")}
            error={invalid("date")}
          >
            <DateField
              value={values.date}
              onChange={(e) => set("date", e.target.value)}
            />
          </Field>
          <Field
            id={`${id}-quantity`}
            label={t("quantity")}
            help={
              <HelpPopover label={t("quantity")}>
                {extras("operationQuantityHint")}
              </HelpPopover>
            }
            error={invalid("quantity")}
          >
            <Input
              inputMode="decimal"
              value={values.quantity}
              onChange={(e) => set("quantity", e.target.value)}
            />
          </Field>
          {values.type === "buy" && (
            <div className="min-w-0 @md:col-span-2">
              <p id={modeLabel} className={`${fieldLabel} mb-1.5`}>
                {extras("priceMode")}
              </p>
              <SegmentedControl
                name={`${id}-price-mode`}
                aria-labelledby={modeLabel}
                fill
                value={priceMode}
                onValueChange={setPriceMode}
                options={[
                  { value: "unit", label: extras("priceMode_unit") },
                  { value: "total", label: extras("priceMode_total") },
                ]}
              />
            </div>
          )}
          {mode === "total" ? (
            <Field
              key="grossTotal"
              id={`${id}-grossTotal`}
              label={extras("grossTotal")}
              help={
                <HelpPopover label={extras("grossTotal")}>
                  {extras("grossTotalHelp")}
                </HelpPopover>
              }
              hint={
                <>
                  <span aria-live="polite" className="block">
                    {priceHint}
                  </span>
                  {referenceHint && (
                    <span className="mt-0.5 block">{referenceHint}</span>
                  )}
                </>
              }
              error={invalid("grossTotal")}
            >
              <MoneyInput
                value={values.grossTotal}
                onValueChange={(value) => set("grossTotal", value)}
              />
            </Field>
          ) : (
            <Field
              key="unitPrice"
              id={`${id}-unitPrice`}
              label={t("price")}
              help={
                <HelpPopover label={t("price")}>{t("priceHint")}</HelpPopover>
              }
              hint={<span aria-live="polite">{priceHint}</span>}
              error={invalid("unitPrice")}
            >
              <Input
                inputMode="decimal"
                value={displayedUnit}
                onChange={(e) => {
                  setUnitTyped(true);
                  set("unitPrice", e.target.value);
                }}
              />
            </Field>
          )}
          <Field
            id={`${id}-costs`}
            label={extras("operationCosts")}
            help={
              <HelpPopover label={extras("operationCosts")}>
                {extras("operationCostsHint")}
              </HelpPopover>
            }
            error={invalid("costs")}
          >
            <MoneyInput
              value={values.costs}
              onValueChange={(value) => set("costs", value)}
            />
          </Field>
          <Field
            id={`${id}-note`}
            label={t("note")}
            className="@md:col-span-2"
            error={invalid("note")}
          >
            <Input
              maxLength={300}
              value={values.note}
              onChange={(e) => set("note", e.target.value)}
            />
          </Field>
          {preview && <div className="@md:col-span-2">{preview}</div>}
          <div
            className={`flex flex-wrap items-center gap-2 @md:col-span-2 ${dialog ? "justify-end border-t border-divider pt-4" : ""}`}
          >
            <FormDialogCancel />
            <Button type="submit" aria-busy={pending}>
              {pending
                ? t("saving")
                : operation
                  ? t("saveChanges")
                  : extras("addOperation")}
            </Button>
          </div>
        </fieldset>
        <div className="@md:col-span-2">
          <MutationError
            error={error}
            reviewHref={`/app/investments/assets/${assetId}`}
            message={
              error === "invalid"
                ? extras(
                    values.type === "sell"
                      ? "sellTooLarge"
                      : "operationBreaksSale",
                  )
                : null
            }
          />
        </div>
      </form>
    </div>
  );
}
