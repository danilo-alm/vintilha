"use client";
import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { isPositiveText, type Values } from "@/components/forms/fields";
import { RecordForm } from "@/components/forms/record-form";
import { Notice } from "@/components/ui/notice";
import { moneyDecimalSeparator } from "@/lib/money-input";
import { useRecordDay } from "@/lib/use-day-month";
import {
  accountOptions,
  type PayAccount,
} from "@/modules/cards/components/pay-accounts";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import {
  isZeroAmount,
  sameDecimal,
} from "@/modules/transactions/read-models/amounts";
import {
  operationTotal,
  operationTypes,
  unitPriceOf,
  type Operation,
} from "../domain/performance";
import type { Quote } from "../domain/portfolio";
import {
  byTotal,
  operationAnswers,
  operationDetailsOf,
  operationProblems,
} from "../read-models/asset-record-answers";
import { marketReferencePrice } from "../read-models/investments";

/** A quote day the form knows about, to warn before saving that it will be kept. */
export type QuoteDay = Pick<Quote, "date" | "price" | "nature">;

/** The delayed market price offered as the starting value of a new operation. */
type Reference =
  | { status: "off" | "loading" | "none" }
  | { status: "found"; price: string; marketTime: string; stale: boolean };
type SavedOperation = {
  operation?: {
    quote:
      | null
      | { outcome: "recorded"; date: string; price: string }
      | { outcome: "kept"; date: string };
  };
};

const validPrice = (value: string) =>
  /^(0|[1-9]\d{0,11})(\.\d{1,6})?$/.test(value) && isPositiveText(value);

/** The market figure as a storable unit price: six places at most, never zero. */
function useMarketReference(assetId: string, suggest: boolean) {
  const [reference, setReference] = useState<Reference>({
    status: suggest ? "loading" : "off",
  });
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
            ? marketReferencePrice(quote.quote.price, validPrice)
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
  return reference;
}

/**
 * Buy or sell of one asset. A new operation starts from the delayed market price when there is
 * one, as a suggestion; only a price the person typed becomes their quote for the day. A buy can
 * be entered by its traded total, from which the server derives the unit price.
 */
export function OperationForm({
  assetId,
  assetName,
  accounts,
  cashAccounts = [],
  today,
  operation,
  quotes,
  marketEnabled,
}: {
  assetId: string;
  /** Names the transfer that pays for the trade. */
  assetName: string;
  accounts: { id: string; nickname: string }[];
  /** Where the money of a new trade may leave or arrive. */
  cashAccounts?: readonly PayAccount[];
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
  const day = useRecordDay();
  const reference = useMarketReference(assetId, !operation && marketEnabled);
  const suggested = reference.status === "found" ? reference.price : null;
  const details = (values: Values, record?: Operation) => {
    const typed = operationDetailsOf(values, assetId, false);
    if (byTotal(values))
      return {
        ...typed,
        recordQuote:
          !record?.grossTotal ||
          !sameDecimal(typed.grossTotal!, record.grossTotal) ||
          !sameDecimal(typed.quantity, record.quantity),
      };
    // The suggestion alone is not the statement of the person.
    if (!typed.unitPrice && suggested && !record)
      return { ...typed, unitPrice: suggested };
    return {
      ...typed,
      recordQuote:
        !record ||
        !!record.grossTotal ||
        !sameDecimal(typed.unitPrice!, record.unitPrice),
    };
  };
  const problems = (values: Values, record?: Operation) => {
    const found = operationProblems(details(values, record));
    // The derived price has to fit what a price can be.
    const derived = derivedPrice(details(values, record));
    return derived !== null && !validPrice(derived)
      ? [...found, "grossTotal"]
      : found;
  };
  const derivedPrice = ({
    grossTotal,
    quantity,
  }: Pick<ReturnType<typeof details>, "grossTotal" | "quantity">) =>
    grossTotal !== null &&
    /^\d+(\.\d{1,2})?$/.test(grossTotal) &&
    /^\d+(\.\d{1,8})?$/.test(quantity) &&
    isPositiveText(quantity)
      ? unitPriceOf(grossTotal, quantity)
      : null;
  const momentLabel = (instant: string) =>
    new Intl.DateTimeFormat(locale, {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "America/Sao_Paulo",
    }).format(new Date(instant));
  const fullDay = (date: string) =>
    new Intl.DateTimeFormat(locale, {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(`${date}T12:00:00Z`));

  const referenceNote = (kept: boolean) =>
    reference.status === "found" ? (
      <>
        {kept
          ? `${extras("marketReference", { when: momentLabel(reference.marketTime) })}. ${extras("marketReferenceAdjust")}`
          : extras.rich("marketReferencePrice", {
              price: () => <MoneyValue value={reference.price} />,
              when: momentLabel(reference.marketTime),
            })}
        {reference.stale && ` ${extras("marketReferenceCached")}`}
      </>
    ) : null;
  const unitNote = (values: Values) =>
    reference.status === "loading"
      ? extras("marketReferenceLoading")
      : (referenceNote(!values.unitPrice) ??
        (operation ? undefined : extras("priceFromNote")));
  const totalNote = (values: Values) => {
    const derived = derivedPrice(details(values));
    return (
      <>
        <span className="block">
          {derived === null ? (
            extras("derivedNeedsInputs")
          ) : validPrice(derived) ? (
            extras.rich("derivedUnitPrice", {
              price: () => <MoneyValue value={derived} />,
            })
          ) : (
            <span className="text-warning">
              {extras(
                isPositiveText(derived) ? "derivedTooLarge" : "derivedTooSmall",
              )}
            </span>
          )}
        </span>
        {referenceNote(false)}
      </>
    );
  };
  /** Whether saving also writes the person's quote of the day, said before they save. */
  const quotePreview = (values: Values) => {
    const next = details(values, operation);
    const price = derivedPrice(next) ?? next.unitPrice;
    if (!next.recordQuote || !next.date || !price || !validPrice(price))
      return null;
    const existing = quotes.find((quote) => quote.date === next.date);
    return existing ? (
      <Notice tone="warning" role="note">
        {extras.rich("quoteWillKeep", {
          date: fullDay(next.date),
          nature: t(`nature_${existing.nature}`),
          price: () => <MoneyValue value={existing.price} />,
        })}
      </Notice>
    ) : (
      <Notice role="note">
        {extras.rich("quoteWillRecord", {
          date: fullDay(next.date),
          price: () => <MoneyValue value={price} />,
        })}
      </Notice>
    );
  };

  return (
    <RecordForm<Operation>
      record={operation}
      name={operation ? "operation" : `operation-${assetId}`}
      url="/api/investments/operations"
      recordKey="operation"
      change={{ action: undefined }}
      answers={(record) => ({
        ...operationAnswers(
          { accountId: accounts[0]?.id ?? "", date: today },
          record,
        ),
        cashAccountId: "",
      })}
      data={(values, record) => {
        const quantity = {
          name: "quantity",
          label: t("quantity"),
          type: "decimal" as const,
          places: 8,
          positive: true,
          hint: extras("operationQuantityHint"),
        };
        return [
          {
            id: "type",
            question: extras("operationTypeQuestion"),
            fields: [
              {
                name: "type",
                label: extras("operationType"),
                type: "select",
                options: operationTypes.map((type) => ({
                  value: type,
                  label: extras(`op_${type}`),
                })),
              },
            ],
            choices: operationTypes.map((type) => ({
              value: type,
              label: extras(`operationType_${type}`),
            })),
          },
          {
            id: "accountId",
            question:
              accounts.length > 1 ? extras("brokerQuestion") : undefined,
            fields: [
              {
                name: "accountId",
                label: t("brokerAccount"),
                type: "select",
                options: accounts.map((account) => ({
                  value: account.id,
                  label: account.nickname,
                })),
              },
            ],
          },
          {
            id: "quantity",
            question: extras("operationQuantityQuestion"),
            fields: [quantity],
          },
          {
            id: "price",
            question: extras("operationPriceQuestion"),
            label: extras("operationPriceLine"),
            suggestion:
              values.priceMode !== "total" || values.type !== "buy"
                ? suggested?.replace(".", moneyDecimalSeparator(locale))
                : undefined,
            show: byTotal(values) ? (
              extras.rich("operationTotalPaid", {
                value: () => (
                  <MoneyValue value={details(values).grossTotal || null} />
                ),
              })
            ) : (
              <MoneyValue value={details(values).unitPrice || null} />
            ),
            fields: [
              // Changed together later: one without the other would be another trade.
              ...(record ? [quantity] : []),
              {
                name: "priceMode",
                label: extras("priceMode"),
                type: "select",
                segmented: true,
                options: [
                  { value: "unit", label: extras("priceMode_unit") },
                  { value: "total", label: extras("priceMode_total") },
                ],
                when: (v) => v.type === "buy",
              },
              {
                name: "unitPrice",
                label: t("price"),
                type: "decimal",
                places: 6,
                positive: true,
                currency: "BRL",
                hint: t("priceHint"),
                note: unitNote(values),
                when: (v) => !byTotal(v),
              },
              {
                name: "grossTotal",
                label: extras("grossTotal"),
                type: "money",
                hint: extras("grossTotalHelp"),
                note: totalNote(values),
                when: byTotal,
              },
            ],
            extra: quotePreview,
          },
          {
            id: "cashAccountId",
            question:
              record || !cashAccounts.length
                ? undefined
                : extras(
                    values.type === "sell"
                      ? "cashInQuestion"
                      : "cashOutQuestion",
                  ),
            help: extras("cashHelp"),
            label: extras(values.type === "sell" ? "cashIn" : "cashOut"),
            fields: [
              {
                name: "cashAccountId",
                label: extras(values.type === "sell" ? "cashIn" : "cashOut"),
                type: "select",
                options: [
                  ...accountOptions(cashAccounts),
                  { value: "", label: extras("cashNone") },
                ],
                when: () => !record && cashAccounts.length > 0,
              },
            ],
          },
          {
            id: "date",
            fields: [
              { name: "date", label: extras("operationDate"), type: "date" },
            ],
          },
          {
            id: "costs",
            label: extras("operationCostsLine"),
            fields: [
              {
                name: "costs",
                label: extras("operationCosts"),
                type: "money",
                hint: extras("operationCostsHint"),
              },
            ],
          },
          {
            id: "note",
            label: extras("itemNoteLine"),
            fields: [
              {
                name: "note",
                label: t("note"),
                type: "text",
                max: 300,
                optional: true,
              },
            ],
          },
        ];
      }}
      details={(values, record) =>
        record
          ? details(values, record)
          : {
              ...details(values),
              ...(values.cashAccountId
                ? {
                    cashAccountId: String(values.cashAccountId),
                    cashDescription: extras(
                      values.type === "sell" ? "cashSold" : "cashBought",
                      { asset: assetName },
                    ).slice(0, 160),
                  }
                : { cashAccountId: null }),
            }
      }
      problems={problems}
      message={(field) =>
        field === "quantity"
          ? extras("quantityError")
          : field === "unitPrice" || field === "grossTotal"
            ? extras("priceError")
            : undefined
      }
      failure={(failure, values) =>
        failure === "invalid"
          ? extras(
              values.type === "sell" ? "sellTooLarge" : "operationBreaksSale",
            )
          : null
      }
      summary={(values) => {
        const { type, quantity, unitPrice, grossTotal, costs, date } =
          details(values);
        const total = operationTotal({
          type: type as Operation["type"],
          quantity,
          unitPrice: unitPrice ?? "0",
          grossTotal,
          costs,
        });
        return (
          <div className="mb-3 space-y-3">
            <p className="text-[13px] leading-5 text-muted-foreground">
              {extras.rich(
                isZeroAmount(costs) ? "operationOnFree" : "operationOn",
                {
                  date: day(date),
                  costs: () => <MoneyValue value={costs} />,
                  total: () => <MoneyValue value={total} />,
                },
              )}
            </p>
            {quotePreview(values)}
          </div>
        );
      }}
      submitLabel={extras("addOperation")}
      savedLabel={(result) => {
        const quote = (result as SavedOperation).operation?.quote;
        return quote?.outcome === "recorded"
          ? extras("operationSavedQuoteRecorded", { date: fullDay(quote.date) })
          : quote?.outcome === "kept"
            ? extras("operationSavedQuoteKept", { date: fullDay(quote.date) })
            : t("saved");
      }}
      reviewHref={`/app/investments/assets/${assetId}`}
    />
  );
}
