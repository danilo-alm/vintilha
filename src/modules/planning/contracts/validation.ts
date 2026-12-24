import { z } from "zod";
import { amount, day } from "@/modules/transactions/contracts/validation";
import { cycle } from "@/modules/cards/contracts/validation";
import { goalKinds } from "../domain/goal";
import { recurrenceUnits } from "../domain/recurrence";

const uuid = z.string().uuid();
const text = (max: number) =>
  z
    .string()
    .max(max)
    .trim()
    .refine((value) => !/[\u0000-\u001f\u007f]/u.test(value));
export const signedAmount = z
  .string()
  .regex(/^-?(0|[1-9]\d{0,11})(\.\d{1,2})?$/)
  .transform((value) => {
    const [whole, fraction = ""] = value.split(".");
    const out = `${whole}.${fraction.padEnd(2, "0")}`;
    return out === "-0.00" ? "0.00" : out;
  });
const versioned = <T extends z.ZodType>(details: T) =>
  z.object({ version: z.number().int().positive(), details }).strict();

export const budgetDetailsSchema = z
  .object({
    name: text(80).min(1),
    categoryId: uuid.nullable(),
    limit: amount,
    startMonth: cycle,
    carryOver: z.enum(["carry", "reset"]),
    cardBase: z.enum(["consumption", "commitments"]),
    alertPercent: z.number().int().min(1).max(100),
  })
  .strict();
export const budgetChangeSchema = z.discriminatedUnion("action", [
  z
    .object({ action: z.literal("edit") })
    .merge(versioned(budgetDetailsSchema))
    .strict(),
  z
    .object({
      action: z.literal("archive"),
      version: z.number().int().positive(),
      archived: z.boolean(),
    })
    .strict(),
]);

export const intervalLimit = {
  day: 365,
  week: 52,
  month: 36,
  year: 10,
} as const;
export const recurrenceDetailsSchema = z
  .object({
    name: text(80).min(1),
    kind: z.enum(["income", "expense"]),
    amount,
    amountType: z.enum(["fixed", "estimated"]),
    unit: z.enum(recurrenceUnits),
    interval: z.number().int().min(1).max(365),
    startDate: day,
    endDate: day.nullable(),
    accountId: uuid,
    categoryId: uuid.nullable(),
    active: z.boolean(),
  })
  .strict()
  .refine((v) => v.interval <= intervalLimit[v.unit], { path: ["interval"] })
  .refine((v) => v.endDate === null || v.endDate >= v.startDate, {
    path: ["endDate"],
  })
  .refine((v) => v.kind === "expense" || v.categoryId === null, {
    path: ["categoryId"],
  });
export const recurrenceActionSchema = z.discriminatedUnion("action", [
  z
    .object({ action: z.literal("edit") })
    .merge(versioned(recurrenceDetailsSchema))
    .strict(),
  z
    .object({
      action: z.literal("changeFuture"),
      version: z.number().int().positive(),
      from: day,
      details: recurrenceDetailsSchema,
    })
    .strict(),
  z
    .object({
      action: z.literal("skip"),
      version: z.number().int().positive(),
      date: day,
    })
    .strict(),
  z
    .object({
      action: z.literal("override"),
      version: z.number().int().positive(),
      date: day,
      amount,
    })
    .strict(),
  z
    .object({
      action: z.literal("restoreOccurrence"),
      version: z.number().int().positive(),
      date: day,
    })
    .strict(),
  z
    .object({
      action: z.literal("link"),
      version: z.number().int().positive(),
      date: day,
      entryId: uuid,
    })
    .strict(),
  z
    .object({
      action: z.literal("unlink"),
      version: z.number().int().positive(),
      date: day,
    })
    .strict(),
  z
    .object({
      action: z.literal("setActive"),
      version: z.number().int().positive(),
      active: z.boolean(),
      endDate: day.nullable().optional(),
    })
    .strict(),
]);
export const dismissSchema = z
  .object({ key: text(300).min(1), signature: text(100).min(1) })
  .strict();
export const rangeSchema = z
  .object({ from: day.optional(), to: day.optional() })
  .strict()
  .refine((v) => !v.from || !v.to || v.from <= v.to);

export const goalDetailsSchema = z
  .object({
    kind: z.enum(goalKinds),
    name: text(80).min(1),
    target: amount.nullable(),
    deadline: day.nullable(),
    priority: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    accountId: uuid.nullable(),
    categoryId: uuid.nullable(),
    emergencyMonths: z.number().int().min(1).max(60).nullable(),
    essentialCategoryIds: z.array(uuid).max(30),
    essentialMonthly: amount.nullable(),
  })
  .strict()
  .refine((v) => v.kind === "emergency" || v.target !== null, {
    path: ["target"],
  })
  .refine((v) => v.kind !== "emergency" || v.emergencyMonths !== null, {
    path: ["emergencyMonths"],
  })
  .refine(
    (v) =>
      v.kind !== "emergency" ||
      v.essentialCategoryIds.length > 0 ||
      v.essentialMonthly !== null,
    { path: ["essentialCategoryIds"] },
  )
  .refine((v) => v.kind === "provision" || v.categoryId === null, {
    path: ["categoryId"],
  })
  .refine((v) => v.kind !== "provision" || v.deadline !== null, {
    path: ["deadline"],
  });
export const goalActionSchema = z.discriminatedUnion("action", [
  z
    .object({ action: z.literal("edit") })
    .merge(versioned(goalDetailsSchema))
    .strict(),
  z
    .object({
      action: z.literal("contribute"),
      version: z.number().int().positive(),
      requestId: uuid,
      date: day,
      amount: signedAmount.refine((v) => v !== "0.00"),
      note: text(200),
    })
    .strict(),
  z
    .object({
      action: z.literal("setStatus"),
      version: z.number().int().positive(),
      status: z.enum(["active", "completed", "archived"]),
    })
    .strict(),
]);

const month = cycle;
export const adjustmentSchema = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("purchase"),
      name: text(80).min(1),
      amount,
      installments: z.number().int().min(1).max(48),
      startMonth: month,
    })
    .strict(),
  z
    .object({
      type: z.literal("recurring-expense"),
      name: text(80).min(1),
      amount,
      startMonth: month,
      endMonth: month.nullable(),
    })
    .strict(),
  z
    .object({
      type: z.literal("income-change"),
      name: text(80).min(1),
      amount: signedAmount,
      startMonth: month,
      endMonth: month.nullable(),
    })
    .strict(),
  z
    .object({
      type: z.literal("category-cut"),
      name: text(80).min(1),
      categoryId: uuid,
      percent: z.number().int().min(1).max(100),
      startMonth: month,
      endMonth: month.nullable(),
    })
    .strict(),
]);
export const scenarioDetailsSchema = z
  .object({
    name: text(80).min(1),
    horizon: z.number().int().min(3).max(24),
    adjustments: z.array(adjustmentSchema).max(20),
  })
  .strict();
export const scenarioChangeSchema = z.discriminatedUnion("action", [
  z
    .object({ action: z.literal("edit") })
    .merge(versioned(scenarioDetailsSchema))
    .strict(),
  z
    .object({
      action: z.literal("archive"),
      version: z.number().int().positive(),
      archived: z.boolean(),
    })
    .strict(),
]);
export const projectionQuerySchema = z
  .object({
    until: day.optional(),
    deductReservations: z.enum(["true", "false"]).optional(),
  })
  .strict();
export const monthQuerySchema = z.object({ month: month.optional() }).strict();

const planningUuid = z.string().uuid();
const planningText = (max: number) =>
  z
    .string()
    .max(max)
    .trim()
    .refine((value) => !/[\u0000-\u001f\u007f]/u.test(value));
const planningMonth = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const planningAmount = z.string().regex(/^(0|[1-9]\d{0,11})(\.\d{1,2})?$/);
export const payOccurrenceSchema = z
  .object({
    requestId: planningUuid,
    /** Scheduled occurrence date in the series. */
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    /** When it really left the account; defaults to the scheduled date. */
    paidOn: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    amount: planningAmount.optional(),
    accountId: planningUuid.optional(),
  })
  .strict();
export const envelopeSchema = z
  .object({
    name: planningText(80).min(1),
    categoryIds: z.array(planningUuid).max(50),
  })
  .strict();
export const envelopeAllocationSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("allocate"),
      version: z.number().int().positive(),
      month: planningMonth,
      amount: planningAmount,
    })
    .strict(),
  z
    .object({
      action: z.literal("move"),
      version: z.number().int().positive(),
      month: planningMonth,
      amount: planningAmount,
      toId: planningUuid,
    })
    .strict(),
  z
    .object({
      action: z.literal("edit"),
      version: z.number().int().positive(),
      name: planningText(80).min(1),
      categoryIds: z.array(planningUuid).max(50),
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
