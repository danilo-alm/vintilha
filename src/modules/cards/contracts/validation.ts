import { z } from "zod";
import { institutions } from "@/modules/institutions/catalog";
import { amount, day } from "@/modules/transactions/contracts/validation";
import { cardBrands, chargeKinds, obligationTypes } from "../domain/card";

const text = (max: number) =>
  z
    .string()
    .max(max)
    .trim()
    .refine((value) => !/[\u0000-\u001f\u007f]/u.test(value));
export const cycle = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
  .refine((value) => value >= "1900-01" && value <= "9999-12");
const uuid = z.string().uuid();

export const cardDetailsSchema = z
  .object({
    nickname: text(80).min(1),
    institutionId: z
      .string()
      .refine((id) => institutions.some((item) => item.id === id))
      .nullable(),
    last4: z
      .string()
      .regex(/^\d{4}$/)
      .nullable(),
    product: text(80),
    closingDay: z.number().int().min(1).max(31),
    dueDay: z.number().int().min(1).max(31),
    creditLimit: amount.nullable(),
    payAccountId: uuid.nullable(),
    currency: z.literal("BRL"),
    brand: z.enum(cardBrands).nullable().optional(),
  })
  .strict();
/** `openInvoice`: what the current statement already has when the card is registered. */
export const cardCreateSchema = cardDetailsSchema.extend({
  openInvoice: z
    .object({ amount, description: text(160).min(1) })
    .strict()
    .nullable()
    .default(null),
});
export const cardChangeSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("edit"),
      version: z.number().int().positive(),
      details: cardDetailsSchema,
      /** First cycle under new closing or due days; earlier invoices keep their terms. */
      effectiveFromCycle: cycle.optional(),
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
export const chargeDetailsSchema = z
  .object({
    kind: z.enum(chargeKinds),
    date: day,
    description: text(160).min(1),
    merchant: text(120),
    amount,
    installments: z.number().int().min(1).max(48),
    installmentNumber: z.number().int().min(1).max(48).nullable(),
    firstCycle: cycle,
    categoryId: uuid.nullable(),
    refundOf: uuid.nullable(),
  })
  .strict()
  .refine(
    (v) =>
      v.installmentNumber === null || v.installmentNumber <= v.installments,
  )
  .refine((v) => v.kind === "refund" || v.refundOf === null)
  .refine(
    (v) =>
      v.kind === "refund" ||
      v.kind === "purchase" ||
      v.kind === "fee" ||
      v.installments === 1,
  )
  .refine(
    (v) =>
      v.kind !== "refund" ||
      (v.installments === 1 &&
        v.installmentNumber === null &&
        v.refundOf !== null),
  )
  .refine((v) => v.kind !== "refund" || v.categoryId === null);
export const createChargeSchema = z
  .object({ requestId: uuid, details: chargeDetailsSchema })
  .strict();
export const paymentSchema = z
  .object({
    requestId: uuid,
    cycle,
    accountId: uuid,
    date: day,
    amount,
    description: text(160).optional(),
  })
  .strict();
export const viewQuerySchema = z
  .object({ month: cycle.optional(), cardId: uuid.optional() })
  .strict();
export const chargeEditSchema = z
  .object({
    version: z.number().int().positive(),
    details: chargeDetailsSchema,
  })
  .strict();
export const chargeRemoveSchema = z
  .object({ version: z.number().int().positive() })
  .strict();
export const obligationSchema = z
  .object({
    requestId: uuid,
    type: z.enum(obligationTypes),
    cycle,
    financedAmount: amount,
    installments: z.number().int().min(1).max(48),
    installmentAmount: amount,
    firstCycle: cycle,
    note: text(160),
  })
  .strict()
  .refine((v) => v.firstCycle > v.cycle, { path: ["firstCycle"] })
  .refine((v) => v.type !== "revolving" || v.installments === 1, {
    path: ["installments"],
  });
export const termsPreviewSchema = z
  .object({
    closingDay: z.number().int().min(1).max(31),
    dueDay: z.number().int().min(1).max(31),
    fromCycle: cycle,
  })
  .strict();
export const installmentLinkSchema = z
  .object({ chargeIds: z.array(uuid).min(2).max(48) })
  .strict();
