"use client";
import { useLocale, useTranslations } from "next-intl";
import type { Values } from "@/components/forms/fields";
import { RecordForm } from "@/components/forms/record-form";
import { QuestionForm } from "@/components/forms/question-form";
import { Notice } from "@/components/ui/notice";
import { useRecordDay } from "@/lib/use-day-month";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import {
  causes,
  incomeKinds,
  manualQuoteNatures,
  quoteSources,
  type Declaration,
  type Income,
  type Quote,
} from "../domain/portfolio";
import { eventTypes } from "../domain/performance";
import {
  asRecorded,
  declarationAnswers,
  declarationDetailsOf,
  declarationProblems,
  eventAnswers,
  eventDetailsOf,
  eventEffect,
  eventProblems,
  incomeAnswers,
  incomeDetailsOf,
  incomeProblems,
  quoteAnswers,
  quoteDetailsOf,
  quoteProblems,
} from "../read-models/asset-record-answers";
import { eventEffectKey, formatDecimal } from "./format-decimal";
import { isMarketQuoteSource } from "./market-windows";

export { AssetForm } from "./asset-form";
export { OperationForm, type QuoteDay } from "./operation-form";

type Broker = { id: string; nickname: string };
const page = (assetId: string) => `/app/investments/assets/${assetId}`;
/** These routes take the version and the details, without naming an action. */
const revision = { action: undefined };
const aside = "mb-2 text-[13px] leading-5 text-muted-foreground";

export function DeclarationForm({
  assetId,
  accounts,
  today,
  declaration,
}: {
  assetId: string;
  accounts: Broker[];
  today: string;
  declaration?: Pick<
    Declaration,
    | "id"
    | "version"
    | "accountId"
    | "effectiveDate"
    | "quantity"
    | "costTotal"
    | "cause"
    | "note"
  >;
}) {
  const t = useTranslations("Investments");
  const extras = useTranslations("InvestmentsExtras");
  const day = useRecordDay();
  const details = (values: Values) => declarationDetailsOf(values, assetId);
  return (
    <RecordForm
      record={declaration}
      name={declaration ? "declaration" : `declaration-${assetId}`}
      url="/api/investments/declarations"
      recordKey="declaration"
      change={revision}
      answers={(record) =>
        declarationAnswers(
          { accountId: accounts[0]?.id ?? "", date: today },
          record,
        )
      }
      data={() => [
        {
          id: "accountId",
          question: accounts.length > 1 ? extras("brokerQuestion") : undefined,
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
          question: extras("positionQuestion"),
          fields: [
            {
              name: "quantity",
              label: t("quantity"),
              type: "decimal",
              places: 8,
              hint: t("quantityHint"),
            },
          ],
        },
        {
          id: "costTotal",
          question: extras("costQuestion"),
          fields: [
            {
              name: "costTotal",
              label: t("costTotal"),
              type: "money",
              optional: true,
              hint: t("costHint"),
            },
          ],
        },
        {
          id: "effectiveDate",
          fields: [
            {
              name: "effectiveDate",
              label: t("effectiveDate"),
              type: "date",
              hint: t("effectiveDateHint"),
            },
          ],
        },
        {
          id: "cause",
          fields: [
            {
              name: "cause",
              label: t("cause"),
              type: "select",
              options: causes.map((cause) => ({
                value: cause,
                label: t(`cause_${cause}`),
              })),
              hint: t("causeHint"),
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
      ]}
      details={details}
      problems={(values) => declarationProblems(details(values))}
      message={(field) =>
        field === "quantity" ? extras("quantityError") : undefined
      }
      summary={(values) => (
        <p className={aside}>
          {extras("positionOn", { date: day(String(values.effectiveDate)) })}
        </p>
      )}
      submitLabel={t("declarePosition")}
      savedLabel={t("saved")}
      reviewHref={page(assetId)}
    />
  );
}

/**
 * The quote's source in words when the application wrote it: a reserved id is never shown raw.
 * `marketSource` is the market reader's id; a delayed quote always came from the market.
 */
export function reservedQuoteSource(
  quote: Pick<Quote, "source" | "nature">,
  marketSource?: string,
): "market" | "operation" | "connection" | null {
  if (quote.source === quoteSources.operation) return "operation";
  if (quote.source === quoteSources.connection) return "connection";
  if (
    quote.nature === "delayed" ||
    isMarketQuoteSource(quote.source, marketSource)
  )
    return "market";
  return null;
}

export function QuoteForm({
  assetId,
  today,
  quote,
  marketSource,
}: {
  assetId: string;
  today: string;
  quote?: Quote;
  /** Id the market recording writes as source, to name it instead of showing it. */
  marketSource?: string;
}) {
  const t = useTranslations("Investments");
  const extras = useTranslations("InvestmentsExtras");
  const day = useRecordDay();
  const reservedOf = (item?: Quote) =>
    item ? reservedQuoteSource(item, marketSource) : null;
  const details = (values: Values, record?: Quote) =>
    quoteDetailsOf(values, assetId, record, !!reservedOf(record));
  return (
    <RecordForm<Quote>
      record={quote}
      name={quote ? "quote" : `quote-${assetId}`}
      url="/api/investments/quotes"
      recordKey="quote"
      change={revision}
      answers={(record) => quoteAnswers(today, record, !!reservedOf(record))}
      data={(_, record) => {
        const reserved = reservedOf(record);
        const delayed = record?.nature === "delayed";
        const kept = (values: Values) => asRecorded(values, record);
        const nature = {
          name: "nature",
          label: t("nature"),
          type: "select" as const,
          options: manualQuoteNatures.map((value) => ({
            value,
            label: t(`nature_${value}`),
          })),
        };
        const source = {
          name: "source",
          label: t("source"),
          type: "text" as const,
          max: 80,
          optional: true,
        };
        // A recorded market price that changes becomes the person's: they say what it is.
        const own = {
          ...(delayed && {
            nature: {
              ...nature,
              hint: t("natureDelayedHelp"),
              when: (values: Values) => !kept(values),
            },
          }),
          ...(reserved && {
            source: { ...source, when: (values: Values) => !kept(values) },
          }),
        };
        const changing = Object.values(own);
        return [
          {
            id: "price",
            question: extras("quoteQuestion"),
            fields: [
              {
                name: "price",
                label: t("price"),
                type: "decimal",
                places: 6,
                positive: true,
                currency: "BRL",
                hint: t("priceHint"),
              },
              ...changing,
            ],
          },
          {
            id: "date",
            fields: [
              { name: "date", label: t("quoteDate"), type: "date" },
              ...changing,
            ],
          },
          {
            id: "nature",
            fields: [
              delayed
                ? {
                    name: "natureFixed",
                    label: t("nature"),
                    type: "static",
                    text: t("nature_delayed"),
                    hint: t("natureDelayedHelp"),
                  }
                : nature,
            ],
          },
          {
            id: "source",
            label: t("quoteSourceLabel"),
            fields: [
              reserved
                ? {
                    name: "sourceFixed",
                    label: t("quoteSourceLabel"),
                    type: "static",
                    text: t(`quoteSource_${reserved}`),
                  }
                : source,
            ],
          },
        ];
      }}
      details={details}
      problems={(values, record) =>
        quoteProblems(details(values, record), !!record)
      }
      message={(field) =>
        field === "price" ? extras("priceError") : undefined
      }
      summary={(values) => (
        <p className={aside}>
          {extras("quoteOn", {
            date: day(String(values.date)),
            type: t(
              `nature_${values.nature as (typeof manualQuoteNatures)[number]}`,
            ),
          })}
        </p>
      )}
      submitLabel={t("addQuote")}
      savedLabel={t("saved")}
      reviewHref={page(assetId)}
    />
  );
}

export function IncomeForm({
  assetId,
  accounts,
  today,
  income,
  defaults,
}: {
  assetId: string;
  accounts: Broker[];
  today: string;
  income?: Income;
  /** Where a new income starts, from the asset's own history. */
  defaults?: Pick<Income, "kind" | "gross" | "accountId">;
}) {
  const t = useTranslations("Investments");
  const extras = useTranslations("InvestmentsExtras");
  const day = useRecordDay();
  const details = (values: Values) => incomeDetailsOf(values, assetId);
  return (
    <RecordForm<Income>
      record={income}
      name={income ? "income" : `income-${assetId}`}
      url="/api/investments/incomes"
      recordKey="income"
      answers={(record) => incomeAnswers(today, record, defaults)}
      data={(values, record) => {
        const expected = values.status === "expected";
        return [
          {
            id: "kind",
            question: extras("incomeKindQuestion"),
            fields: [
              {
                name: "kind",
                label: t("incomeKind"),
                type: "select",
                options: incomeKinds.map((value) => ({
                  value,
                  label: t(`income_${value}`),
                })),
              },
            ],
          },
          {
            id: "amount",
            question: extras("incomeAmountQuestion"),
            label: extras("incomeAmountLine"),
            fields: [
              {
                name: "entryMode",
                label: t("entryMode"),
                type: "select",
                segmented: true,
                options: [
                  { value: "total", label: t("mode_total") },
                  { value: "per-unit", label: t("mode_unit") },
                ],
              },
              {
                name: "total",
                label: t("incomeTotal"),
                type: "money",
                when: (v) => v.entryMode !== "per-unit",
              },
              {
                name: "unitValue",
                label: t("incomeUnit"),
                type: "decimal",
                currency: "BRL",
                places: 8,
                positive: true,
                when: (v) => v.entryMode === "per-unit",
              },
            ],
            show:
              values.entryMode === "per-unit" ? (
                extras.rich("incomePerUnit", {
                  value: () => (
                    <MoneyValue value={details(values).unitValue || null} />
                  ),
                })
              ) : values.total ? (
                <MoneyValue value={details(values).total} />
              ) : null,
          },
          {
            id: "status",
            question: extras("incomeStatusQuestion"),
            fields: [
              {
                name: "status",
                label: t("incomeStatus"),
                type: "select",
                options: (["received", "expected"] as const).map((value) => ({
                  value,
                  label: extras(`incomeStatus_${value}`),
                })),
              },
            ],
          },
          {
            id: "date",
            question:
              expected && !record ? extras("incomeWhenQuestion") : undefined,
            fields: [{ name: "date", label: t("incomeDate"), type: "date" }],
          },
          {
            id: "accountId",
            label: extras("incomeAccountLine"),
            fields: [
              {
                name: "accountId",
                label: t("destinationAccount"),
                type: "select",
                options: [
                  { value: "", label: t("none") },
                  ...accounts.map((account) => ({
                    value: account.id,
                    label: account.nickname,
                  })),
                ],
              },
            ],
          },
          {
            id: "gross",
            label: extras("incomeGrossLine"),
            show: extras(`incomeGross_${values.gross === true ? "yes" : "no"}`),
            fields: [{ name: "gross", label: t("gross"), type: "checkbox" }],
          },
          {
            id: "eligibleQuantity",
            fields: [
              {
                name: "eligibleQuantity",
                label: t("eligibleQuantity"),
                type: "decimal",
                places: 8,
                optional: true,
                hint: t("eligibleHint"),
              },
              {
                name: "quantityBasis",
                label: t("quantityBasis"),
                type: "select",
                options: (["declared", "estimated"] as const).map((value) => ({
                  value,
                  label: t(`basis_${value}`),
                })),
                when: (v) => !!v.eligibleQuantity,
              },
            ],
          },
          {
            id: "rightsDate",
            label: extras("incomeRightsLine"),
            fields: [
              {
                name: "rightsDate",
                label: t("rightsDate"),
                type: "date",
                optional: true,
                hint: t("rightsDateHint"),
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
      details={details}
      problems={(values) => incomeProblems(details(values))}
      message={(field) =>
        field === "total" || field === "unitValue"
          ? extras("priceError")
          : undefined
      }
      summary={(values) => (
        <p className={aside}>
          {extras(
            values.status === "expected"
              ? "incomeExpectedOn"
              : "incomeReceivedOn",
            { date: day(String(values.date)) },
          )}
        </p>
      )}
      submitLabel={t("addIncome")}
      savedLabel={t("saved")}
      reviewHref={page(assetId)}
    />
  );
}

export function EventForm({ assetId }: { assetId: string }) {
  const t = useTranslations("Investments");
  const extras = useTranslations("InvestmentsExtras");
  const locale = useLocale();
  const details = (values: Values) => eventDetailsOf(values, assetId);
  const effectOf = (values: Values) => {
    const effect = eventEffect(details(values));
    return (
      effect && {
        swapped: effect.swapped,
        text: extras(eventEffectKey(effect.from), {
          from: formatDecimal(effect.from, locale),
          to: formatDecimal(effect.to, locale),
        }),
      }
    );
  };
  const preview = (values: Values) => {
    const effect = effectOf(values);
    return effect?.swapped ? (
      <Notice tone="warning">{extras("eventDirectionWarning")}</Notice>
    ) : null;
  };
  return (
    <QuestionForm
      name={`event-${assetId}`}
      endpoint="/api/investments/events"
      initial={eventAnswers()}
      data={(values) => [
        {
          id: "type",
          question: extras("eventQuestion"),
          fields: [
            {
              name: "type",
              label: extras("eventType"),
              type: "select",
              options: eventTypes.map((type) => ({
                value: type,
                label: extras(`event_${type}`),
              })),
            },
          ],
        },
        {
          id: "factors",
          question: extras("eventFactorsQuestion"),
          label: extras("eventFactorsLine"),
          show: effectOf(values)?.text ?? null,
          fields: [
            {
              name: "factorFrom",
              label: extras("factorFrom"),
              type: "decimal",
              places: 8,
              positive: true,
              hint: extras("factorHint"),
            },
            {
              name: "factorTo",
              label: extras("factorTo"),
              type: "decimal",
              places: 8,
              positive: true,
              note: effectOf(values)?.text,
            },
          ],
          extra: preview,
        },
        {
          id: "date",
          question: extras("eventDateQuestion"),
          help: extras("eventDateHint"),
          fields: [{ name: "date", label: extras("eventDate"), type: "date" }],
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
      ]}
      summary={preview}
      build={details}
      problems={(values) => eventProblems(details(values))}
      message={(field) =>
        field.startsWith("factor") ? extras("factorHint") : undefined
      }
      failure={(failure) =>
        failure === "invalid" ? extras("eventInvalid") : null
      }
      submitLabel={extras("addEvent")}
      savedLabel={t("saved")}
      reviewHref={page(assetId)}
    />
  );
}
