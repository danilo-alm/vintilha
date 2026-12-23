import { starterLocales } from "../domain/starter-labels";
import { z } from "zod";
import { kinds, statuses, Money } from "../domain/ledger";
import { labelIconKeys } from "../domain/label-icon";
import { currencies } from "@/modules/currencies/domain/fx";
const moneyPattern = /^(0|[1-9]\d{0,11})(\.\d{1,2})?$/;
const text = (max: number) =>
  z
    .string()
    .max(max)
    .trim()
    .refine((v) => !/[\u0000-\u001f\u007f]/u.test(v));
export const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => {
    const date = new Date(`${v}T00:00:00Z`);
    return (
      v >= "1900-01-01" &&
      v <= "9999-12-31" &&
      !Number.isNaN(date.valueOf()) &&
      date.toISOString().slice(0, 10) === v
    );
  });
export const amount = z
  .string()
  .regex(/^(0|[1-9]\d{0,11})(\.\d{1,2})?$/)
  .refine(
    (v) => /^(0|[1-9]\d{0,11})(\.\d{1,2})?$/.test(v) && new Money(v).gt(0),
  )
  .transform((v) => new Money(v).toFixed(2));
export const splitSchema = z
  .object({
    id: z.string().uuid().optional(),
    categoryId: z.string().min(1).max(100).nullable(),
    amount,
    note: text(120).default(""),
  })
  .strict();
export const detailsSchema = z
  .object({
    kind: z.enum(kinds),
    amount,
    currency: z.enum(currencies),
    accountId: z.string().min(1).max(100),
    destinationAccountId: z.string().min(1).max(100).nullable(),
    date: day,
    destinationDate: day.nullable(),
    description: text(160).min(1),
    payee: text(120),
    notes: text(500),
    categoryId: z.string().min(1).max(100).nullable(),
    tagIds: z
      .array(z.string().min(1).max(100))
      .max(20)
      .refine((v) => new Set(v).size === v.length),
    status: z.enum(statuses),
    direction: z.enum(["in", "out"]).nullable().optional(),
    destinationAmount: amount.nullable().optional(),
    destinationCurrency: z.enum(currencies).nullable().optional(),
    splits: z.array(splitSchema).min(2).max(20).nullable().optional(),
  })
  .strict()
  .refine((v) =>
    v.kind === "transfer"
      ? !!v.destinationAccountId &&
        v.destinationAccountId !== v.accountId &&
        !!v.destinationDate &&
        v.categoryId === null
      : v.destinationAccountId === null && v.destinationDate === null,
  )
  // Adjustments and reimbursements carry a direction; every other kind has a fixed sign.
  .refine((v) =>
    v.kind === "adjustment" || v.kind === "reimbursement"
      ? !!v.direction && v.categoryId === null && !v.splits
      : !v.direction,
  )
  // A cross-currency amount only exists on a transfer that really changes currency.
  .refine((v) =>
    v.destinationCurrency && v.destinationCurrency !== v.currency
      ? v.kind === "transfer" && !!v.destinationAmount
      : !v.destinationAmount,
  )
  // A divided entry keeps its total: the parts add up to it exactly and hold the categories.
  .refine(
    (v) =>
      !v.splits ||
      ((v.kind === "income" || v.kind === "expense") &&
        v.categoryId === null &&
        v.splits
          .reduce((sum, part) => sum.plus(part.amount), new Money(0))
          .eq(v.amount)),
  );
export const labelSchema = z
  .object({
    name: text(80).min(1),
    type: z.enum(["category", "tag"]),
    icon: z.enum(labelIconKeys).optional(),
    parentId: z.string().min(1).max(100).nullable(),
  })
  .strict()
  .refine((v) => v.type !== "tag" || v.parentId === null);
export const starterLabelsSchema = z
  .object({ locale: z.enum(starterLocales) })
  .strict();
export const uncategorizedCategory = "uncategorized";
export const filtersSchema = z
  .object({
    q: text(160).optional(),
    from: day.optional(),
    to: day.optional(),
    accountId: z.string().max(100).optional(),
    /** Accounts included in the analysis; absent means every account. */
    accountIds: z.array(z.string().max(100)).max(100).optional(),
    institutionId: z.string().max(100).optional(),
    kind: z.enum(kinds).optional(),
    status: z.enum(statuses).optional(),
    categoryId: z.string().max(100).optional(),
    tagId: z.string().max(100).optional(),
    min: amount.optional(),
    max: amount.optional(),
    origin: z.enum(["manual", "import", "reconciliation"]).optional(),
  })
  .strict()
  .refine(
    (v) =>
      (!v.from || !v.to || v.from <= v.to) &&
      (!v.min ||
        !v.max ||
        (moneyPattern.test(v.min) &&
          moneyPattern.test(v.max) &&
          new Money(v.min).lte(v.max))),
  );
export type Filters = z.infer<typeof filtersSchema>;
const uuid = z.string().uuid();
export const ruleSchema = z
  .object({
    name: text(80).min(1),
    matchField: z.enum(["description", "payee", "any"]),
    matchType: z.enum(["contains", "equals", "startsWith"]),
    matchValue: text(120).min(1),
    accountId: uuid.nullable(),
    setCategoryId: uuid.nullable(),
    addTagIds: z.array(uuid).max(10),
    renameTo: text(120).min(1).nullable(),
    active: z.boolean(),
    priority: z.number().int().min(0).max(1000),
  })
  .strict()
  .refine((v) => !!v.setCategoryId || v.addTagIds.length > 0 || !!v.renameTo);
export const viewSchema = z
  .object({
    name: text(60).min(1),
    filters: filtersSchema,
  })
  .strict();
export const batchChangeSchema = z
  .object({
    categoryId: uuid.nullable().optional(),
    addTagIds: z.array(uuid).max(10).optional(),
    removeTagIds: z.array(uuid).max(10).optional(),
    payee: text(120).min(1).optional(),
    status: z.enum(statuses).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0);
export const batchPreviewSchema = z
  .object({ ids: z.array(uuid).min(1).max(500), change: batchChangeSchema })
  .strict();
export const batchApplySchema = z
  .object({
    requestId: uuid,
    items: z
      .array(
        z.object({ id: uuid, version: z.number().int().positive() }).strict(),
      )
      .min(1)
      .max(500),
    change: batchChangeSchema,
  })
  .strict();
export const transferLinkSchema = z
  .object({
    outflowId: uuid,
    inflowId: uuid,
    outflowVersion: z.number().int().positive(),
    inflowVersion: z.number().int().positive(),
  })
  .strict();
export const removeSchema = z
  .object({
    version: z.number().int().positive(),
    confirmReconciled: z.boolean().optional(),
  })
  .strict();
/** The version the removal was asked with, which is what the person saw. */
export const restoreSchema = z
  .object({ version: z.number().int().positive() })
  .strict();
export const rateSchema = z
  .object({
    currency: z.enum(currencies).refine((code) => code !== "BRL"),
    date: day,
    rate: z.string().regex(/^(0|[1-9]\d{0,8})(\.\d{1,8})?$/),
    source: text(120).min(1),
  })
  .strict();
export const createSchema = z
  .object({ requestId: z.string().uuid(), details: detailsSchema })
  .strict();
export const editSchema = z
  .object({
    version: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
    details: detailsSchema,
    /** Required to change a conciliated record; the revision stays in its history. */
    confirmReconciled: z.boolean().optional(),
  })
  .strict();
