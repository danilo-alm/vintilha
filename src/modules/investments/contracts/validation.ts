import { z } from "zod";
import { day } from "@/modules/transactions/contracts/validation";
import {
  assetClasses,
  causes,
  incomeKinds,
  manualQuoteNatures,
  netWorthKinds,
  quoteNatures,
} from "../domain/portfolio";

const uuid = z.string().uuid();
const text = (max: number) =>
  z
    .string()
    .max(max)
    .trim()
    .refine((value) => !/[\u0000-\u001f\u007f]/u.test(value));
const decimal = (places: number) =>
  z
    .string()
    .regex(new RegExp(`^(0|[1-9]\\d{0,11})(\\.\\d{1,${places}})?$`))
    .transform((v) => v.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, ""));
export const quantity = decimal(8);
export const price = decimal(6).refine((v) => Number(v) > 0);
/** Currency with two places, zero allowed (known zero cost differs from unknown cost). */
const currency = z
  .string()
  .regex(/^(0|[1-9]\d{0,11})(\.\d{1,2})?$/)
  .transform((v) => {
    const [whole, fraction = ""] = v.split(".");
    return `${whole}.${fraction.padEnd(2, "0")}`;
  });
const positiveCurrency = currency.refine((v) => Number(v) > 0);

export const assetDetailsSchema = z
  .object({
    name: text(80).min(1),
    ticker: z
      .string()
      .max(12)
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9]{3,12}$/)
      .nullable(),
    assetClass: z.enum(assetClasses),
    listed: z.boolean(),
    currency: z.literal("BRL"),
  })
  .strict();
export const assetChangeSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("edit"),
      version: z.number().int().positive(),
      details: assetDetailsSchema,
    })
    .strict(),
  z
    .object({
      action: z.literal("archive"),
      version: z.number().int().positive(),
      archived: z.boolean(),
    })
    .strict(),
]);
/**
 * The price comes in one of two forms: per unit, or (for a buy) as the traded total of the broker
 * note, from which the server derives the unit price. Costs never enter either one.
 */
const operationShape = z
  .object({
    assetId: uuid,
    accountId: uuid,
    type: z.enum(["buy", "sell"]),
    date: day,
    quantity,
    unitPrice: price.nullable(),
    grossTotal: positiveCurrency.nullable().default(null),
    costs: currency,
    note: text(300),
    /**
     * The person typed this price, so it also becomes their manual quote for the day. Accepting
     * the suggested market price leaves it false: a reference is not the person's statement.
     */
    recordQuote: z.boolean().default(false),
  })
  .strict();
const checkedOperation = <S extends typeof operationShape>(shape: S) =>
  shape
    .refine((v) => Number(v.quantity) > 0, { path: ["quantity"] })
    .refine((v) => (v.unitPrice === null) !== (v.grossTotal === null))
    .refine((v) => v.grossTotal === null || v.type === "buy");
export const operationDetailsSchema = checkedOperation(operationShape);
/** `cashAccountId`: the account the money left or reached; null leaves every account as it is. */
export const operationCreateSchema = checkedOperation(
  operationShape.extend({
    cashAccountId: uuid.nullable().default(null),
    /** Names the transfer in the ledger, in the language of the person. */
    cashDescription: text(160).min(1).optional(),
  }),
);
export const operationChangeSchema = z
  .object({
    version: z.number().int().positive(),
    details: operationDetailsSchema,
  })
  .strict();
export const eventDetailsSchema = z
  .object({
    assetId: uuid,
    type: z.enum(["split", "reverse-split", "bonus"]),
    date: day,
    factorFrom: z.string().regex(/^[1-9]\d{0,8}(\.\d{1,8})?$/),
    factorTo: z.string().regex(/^[1-9]\d{0,8}(\.\d{1,8})?$/),
    note: text(300),
  })
  .strict();
export const declarationDetailsSchema = z
  .object({
    accountId: uuid,
    assetId: uuid,
    effectiveDate: day,
    quantity,
    costTotal: currency.nullable(),
    cause: z.enum(causes),
    note: text(300),
  })
  .strict();
export const declarationChangeSchema = z
  .object({
    version: z.number().int().positive(),
    details: declarationDetailsSchema,
  })
  .strict();
/** Any stored quote, including the delayed ones the market recording writes. */
export const quoteDetailsSchema = z
  .object({
    assetId: uuid,
    date: day,
    price,
    nature: z.enum(quoteNatures),
    source: text(80),
  })
  .strict();
/** What a person may type: every nature but "delayed", which only the market recording assigns. */
export const manualQuoteDetailsSchema = quoteDetailsSchema.extend({
  nature: z.enum(manualQuoteNatures),
});
/**
 * A revision may keep "delayed" only on a quote that already had it and only while its date and
 * price stay as recorded; the use case checks that against the stored quote.
 */
export const quoteChangeSchema = z
  .object({
    version: z.number().int().positive(),
    details: quoteDetailsSchema,
  })
  .strict();
export const incomeDetailsSchema = z
  .object({
    assetId: uuid,
    kind: z.enum(incomeKinds),
    status: z.enum(["expected", "received"]),
    date: day,
    rightsDate: day.nullable(),
    entryMode: z.enum(["per-unit", "total"]),
    unitValue: decimal(8).nullable(),
    total: positiveCurrency.nullable(),
    gross: z.boolean(),
    eligibleQuantity: quantity.nullable(),
    quantityBasis: z.enum(["declared", "estimated"]).nullable(),
    accountId: uuid.nullable(),
    note: text(300),
  })
  .strict()
  .refine((v) =>
    v.entryMode === "per-unit" ? v.unitValue !== null : v.total !== null,
  )
  .refine((v) => v.unitValue === null || Number(v.unitValue) > 0, {
    path: ["unitValue"],
  })
  .refine((v) => (v.quantityBasis === null) === (v.eligibleQuantity === null));
export const incomeActionSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("edit"),
      version: z.number().int().positive(),
      details: incomeDetailsSchema,
    })
    .strict(),
  z
    .object({
      action: z.literal("link"),
      version: z.number().int().positive(),
      entryId: uuid,
    })
    .strict(),
  z
    .object({
      action: z.literal("unlink"),
      version: z.number().int().positive(),
    })
    .strict(),
]);
const allKinds = [...netWorthKinds.asset, ...netWorthKinds.liability] as [
  string,
  ...string[],
];
export const netWorthDetailsSchema = z
  .object({
    side: z.enum(["asset", "liability"]),
    kind: z.enum(allKinds),
    name: text(80).min(1),
    value: currency,
    valueDate: day,
    principal: currency.nullable(),
    note: text(300),
    debt: z
      .object({
        installmentAmount: currency,
        installmentsRemaining: z.number().int().min(1).max(600),
        nextDue: day,
        annualRate: z
          .string()
          .regex(/^\d{1,4}(\.\d{1,4})?$/)
          .nullable(),
        nature: z.enum(["informed", "estimated"]),
      })
      .strict()
      .nullable()
      .optional(),
  })
  .strict()
  .refine((v) => (netWorthKinds[v.side] as readonly string[]).includes(v.kind))
  .refine((v) => v.side === "liability" || v.principal === null)
  .refine((v) => v.side === "liability" || !v.debt);
export const netWorthChangeSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("edit"),
      version: z.number().int().positive(),
      details: netWorthDetailsSchema,
    })
    .strict(),
  z
    .object({
      action: z.literal("archive"),
      version: z.number().int().positive(),
      archived: z.boolean(),
    })
    .strict(),
]);
export const dateQuerySchema = z.object({ date: day.optional() }).strict();
