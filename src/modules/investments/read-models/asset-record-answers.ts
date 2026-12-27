import { contractProblems } from "@/modules/flows/contracts/problems";
import {
  isPositive,
  sameDecimal,
} from "@/modules/transactions/read-models/amounts";
import { normalizeAmount } from "@/modules/transactions/read-models/split-balance";
import {
  assetDetailsSchema,
  declarationDetailsSchema,
  eventDetailsSchema,
  incomeDetailsSchema,
  manualQuoteDetailsSchema,
  operationDetailsSchema,
  quoteDetailsSchema,
} from "../contracts/validation";
import {
  unitPriceOf,
  type CorporateEventDetails,
  type OperationDetails,
} from "../domain/performance";
import {
  normalizeAssetClass,
  type AssetDetails,
  type Declaration,
  type Income,
  type Quote,
} from "../domain/portfolio";

/**
 * What a person answers about the records of an asset, and what the server receives. Answers are
 * the texts typed; "" is what was left out.
 */
type Answers = Readonly<Record<string, string | boolean>>;
const text = (value: unknown) => String(value ?? "").trim();
const decimal = (value: unknown) =>
  normalizeAmount(String(value ?? "")).replace(/\s/g, "");
const optional = (value: unknown) => decimal(value) || null;

// ---- asset ----

export const assetAnswers = (asset?: AssetDetails) => {
  const kind = asset ? normalizeAssetClass(asset.assetClass) : "";
  return {
    ticker: asset?.ticker ?? "",
    name: asset?.name ?? "",
    kind: kind as string,
    listed: kind === "crypto" ? false : (asset?.listed ?? true),
    /** The code whose name and type came from the exchange listing. */
    listing: "",
  };
};
export const assetDetailsOf = (answers: Answers) => ({
  name: text(answers.name),
  ticker: text(answers.ticker).toUpperCase() || null,
  assetClass: answers.kind,
  // A crypto asset is never listed on the exchange.
  listed: answers.kind !== "crypto" && answers.listed === true,
  currency: "BRL" as const,
});
export const assetProblems = (answers: Answers) =>
  contractProblems(assetDetailsSchema, assetDetailsOf(answers), {
    assetClass: "kind",
  });

// ---- operation ----

export const operationAnswers = (
  start: { accountId: string; date: string },
  operation?: OperationDetails,
) => ({
  type: (operation?.type ?? "") as string,
  accountId: operation?.accountId ?? start.accountId,
  date: operation?.date ?? start.date,
  quantity: operation?.quantity ?? "",
  priceMode: operation?.grossTotal ? "total" : "unit",
  unitPrice: operation?.grossTotal ? "" : (operation?.unitPrice ?? ""),
  grossTotal: operation?.grossTotal ?? "",
  costs: operation?.costs ?? "0",
  note: operation?.note ?? "",
});
/** Only a buy can be entered by what was paid in total. */
export const byTotal = (answers: Answers) =>
  answers.type === "buy" && answers.priceMode === "total";
export const operationDetailsOf = (
  answers: Answers,
  assetId: string,
  recordQuote: boolean,
) => ({
  assetId,
  accountId: text(answers.accountId),
  type: answers.type,
  date: text(answers.date),
  quantity: decimal(answers.quantity),
  unitPrice: byTotal(answers) ? null : decimal(answers.unitPrice),
  grossTotal: byTotal(answers) ? decimal(answers.grossTotal) : null,
  costs: decimal(answers.costs),
  note: text(answers.note),
  recordQuote,
});
export const operationProblems = (
  details: ReturnType<typeof operationDetailsOf>,
) => contractProblems(operationDetailsSchema, details);

/** A unit price the contract can keep: six places at most, never zero. */
export const isUnitPrice = (value: string) =>
  /^(0|[1-9]\d{0,11})(\.\d{1,6})?$/.test(value) && isPositive(value);
/** The unit price of a buy typed by its total; null until both numbers are there. */
export const derivedUnitPrice = ({
  grossTotal,
  quantity,
}: {
  grossTotal: string | null;
  quantity: string;
}) =>
  grossTotal !== null &&
  /^\d+(\.\d{1,2})?$/.test(grossTotal) &&
  /^\d+(\.\d{1,8})?$/.test(quantity) &&
  isPositive(quantity)
    ? unitPriceOf(grossTotal, quantity)
    : null;
/**
 * What the server receives for an operation, new or changed. `suggested` is the market price
 * offered: accepting it is not a statement of the person, so it does not become their quote.
 */
export const operationRequestOf = (
  answers: Answers,
  assetId: string,
  suggested: string | null,
  record?: OperationDetails,
) => {
  const typed = operationDetailsOf(answers, assetId, false);
  if (byTotal(answers))
    return {
      ...typed,
      recordQuote:
        !record?.grossTotal ||
        !sameDecimal(typed.grossTotal!, record.grossTotal) ||
        !sameDecimal(typed.quantity, record.quantity),
    };
  if (!typed.unitPrice && suggested && !record)
    return { ...typed, unitPrice: suggested };
  return {
    ...typed,
    recordQuote:
      !record ||
      !!record.grossTotal ||
      !sameDecimal(typed.unitPrice!, record.unitPrice!),
  };
};
/** The refusals of the contract and a derived price that would not fit what a price can be. */
export const operationRequestProblems = (
  details: ReturnType<typeof operationRequestOf>,
) => {
  const found = operationProblems(details);
  const derived = derivedUnitPrice(details);
  return derived !== null && !isUnitPrice(derived)
    ? [...found, "grossTotal"]
    : found;
};
/** The price of the quote that saving would also write for the day; null when it writes none. */
export const quoteOfOperation = (
  details: ReturnType<typeof operationRequestOf>,
) => {
  const price = derivedUnitPrice(details) ?? details.unitPrice;
  return details.recordQuote && details.date && price && isUnitPrice(price)
    ? price
    : null;
};

// ---- event ----

export const eventAnswers = () => ({
  type: "",
  date: "",
  factorFrom: "",
  factorTo: "",
  note: "",
});
export const eventDetailsOf = (answers: Answers, assetId: string) => ({
  assetId,
  type: answers.type as CorporateEventDetails["type"],
  date: text(answers.date),
  factorFrom: decimal(answers.factorFrom),
  factorTo: decimal(answers.factorTo),
  note: text(answers.note),
});
export const eventProblems = (details: ReturnType<typeof eventDetailsOf>) =>
  contractProblems(eventDetailsSchema, details);
/** What the factors do; null until both are numbers the contract accepts. */
export function eventEffect(details: ReturnType<typeof eventDetailsOf>) {
  const wrong = eventProblems({ ...details, note: "" });
  if (wrong.includes("factorFrom") || wrong.includes("factorTo")) return null;
  const { factorFrom: from, factorTo: to } = details;
  // Factors are ratios, not money: comparing them only guards against swapping the order.
  const grows = Number(to) > Number(from);
  return {
    from,
    to,
    swapped: details.type === "reverse-split" ? grows : !grows,
  };
}

// ---- declared position ----

type DeclarationDetails = Pick<
  Declaration,
  "accountId" | "effectiveDate" | "quantity" | "costTotal" | "cause" | "note"
>;
export const declarationAnswers = (
  start: { accountId: string; date: string },
  declaration?: DeclarationDetails,
) => ({
  accountId: declaration?.accountId ?? start.accountId,
  effectiveDate: declaration?.effectiveDate ?? start.date,
  quantity: declaration?.quantity ?? "",
  costTotal: declaration?.costTotal ?? "",
  cause: (declaration?.cause ?? "unspecified") as string,
  note: declaration?.note ?? "",
});
export const declarationDetailsOf = (answers: Answers, assetId: string) => ({
  accountId: text(answers.accountId),
  assetId,
  effectiveDate: text(answers.effectiveDate),
  quantity: decimal(answers.quantity),
  // Zero cost and unknown cost are different things.
  costTotal: optional(answers.costTotal),
  cause: answers.cause,
  note: text(answers.note),
});
export const declarationProblems = (
  details: ReturnType<typeof declarationDetailsOf>,
) => contractProblems(declarationDetailsSchema, details);

// ---- quote ----

export const quoteAnswers = (
  today: string,
  quote?: Quote,
  /** The application wrote the source, so it is named and not shown. */
  reserved = false,
) => ({
  date: quote?.date ?? today,
  price: quote?.price ?? "",
  nature: (!quote || quote.nature === "delayed"
    ? "manual"
    : quote.nature) as string,
  source: reserved ? "" : (quote?.source ?? ""),
});
/** A recorded market price keeps its type and source only while it stays as recorded. */
export const asRecorded = (answers: Answers, quote?: Quote) =>
  !!quote &&
  answers.date === quote.date &&
  sameDecimal(decimal(answers.price), quote.price);
export const quoteDetailsOf = (
  answers: Answers,
  assetId: string,
  quote?: Quote,
  reserved = false,
) => {
  const kept = asRecorded(answers, quote);
  return {
    assetId,
    date: text(answers.date),
    price: decimal(answers.price),
    nature: quote?.nature === "delayed" && kept ? "delayed" : answers.nature,
    source: reserved && kept ? quote!.source : text(answers.source),
  };
};
export const quoteProblems = (
  details: ReturnType<typeof quoteDetailsOf>,
  revising: boolean,
) =>
  contractProblems(
    revising ? quoteDetailsSchema : manualQuoteDetailsSchema,
    details,
  );

// ---- income ----

export const incomeAnswers = (
  today: string,
  income?: Income,
  /** Where a new income starts, from the asset's own history. */
  defaults?: Pick<Income, "kind" | "gross" | "accountId">,
) => ({
  kind: (income?.kind ?? "") as string,
  status: (income?.status ?? "") as string,
  date: income?.date ?? today,
  rightsDate: income?.rightsDate ?? "",
  entryMode: (income?.entryMode ?? "total") as string,
  total: income?.total ?? "",
  unitValue: income?.unitValue ?? "",
  eligibleQuantity: income?.eligibleQuantity ?? "",
  quantityBasis: (income?.quantityBasis ?? "declared") as string,
  gross: income?.gross ?? defaults?.gross ?? true,
  accountId: (income ?? defaults)?.accountId ?? "",
  note: income?.note ?? "",
});
export const incomeDetailsOf = (answers: Answers, assetId: string) => {
  const perUnit = answers.entryMode === "per-unit";
  const quantity = optional(answers.eligibleQuantity);
  return {
    assetId,
    kind: answers.kind,
    status: answers.status,
    date: text(answers.date),
    rightsDate: text(answers.rightsDate) || null,
    entryMode: answers.entryMode,
    unitValue: perUnit ? decimal(answers.unitValue) : null,
    total: perUnit ? null : decimal(answers.total),
    gross: answers.gross === true,
    eligibleQuantity: quantity,
    quantityBasis: quantity ? answers.quantityBasis : null,
    accountId: text(answers.accountId) || null,
    note: text(answers.note),
  };
};
export const incomeProblems = (details: ReturnType<typeof incomeDetailsOf>) =>
  contractProblems(incomeDetailsSchema, details);
