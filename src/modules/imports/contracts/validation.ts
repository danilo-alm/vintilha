import { z } from "zod";
import { day } from "@/modules/transactions/contracts/validation";

export const column = z.number().int().min(0).max(200);
/** Rows a bank may write above the table before its header. */
export const maxSkippedRows = 50;
const skipRows = z.number().int().min(0).max(maxSkippedRows).optional();
export const csvOptions = z
  .object({
    delimiter: z.enum([",", ";", "\t", "|"]).optional(),
    hasHeader: z.boolean(),
    skipRows,
    dateFormat: z.enum([
      "yyyy-mm-dd",
      "dd/mm/yyyy",
      "mm/dd/yyyy",
      "dd-mm-yyyy",
    ]),
    decimalSeparator: z.enum([",", "."]),
    invertSign: z.boolean().optional(),
    mapping: z
      .object({
        date: column,
        description: column,
        amount: column.nullable().optional(),
        debit: column.nullable().optional(),
        credit: column.nullable().optional(),
        payee: column.nullable().optional(),
        externalId: column.nullable().optional(),
      })
      .strict()
      .refine(
        (m) =>
          (m.amount !== null && m.amount !== undefined) ||
          (m.debit !== null &&
            m.debit !== undefined &&
            m.credit !== null &&
            m.credit !== undefined),
      ),
  })
  .strict();
export const target = z.discriminatedUnion("type", [
  z.object({ type: z.literal("account"), id: z.string().uuid() }).strict(),
  z
    .object({
      type: z.literal("card"),
      id: z.string().uuid(),
      /** Invoice (YYYY-MM) that receives the lines of this statement. */
      cycle: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
    })
    .strict(),
]);
export const source = z
  .object({
    format: z.enum(["csv", "ofx"]),
    fileName: z.string().max(200).trim().min(1),
    content: z.string().min(1).max(4_000_000),
    target,
    options: csvOptions.optional(),
  })
  .strict()
  .refine((v) => v.format !== "csv" || !!v.options);
export const decisions = z
  .array(
    z
      .object({
        line: z.number().int().positive(),
        action: z.enum(["import", "skip"]),
      })
      .strict(),
  )
  .max(5000)
  .default([]);
export const commitSchema = source.and(
  z.object({ requestId: z.string().uuid(), decisions }),
);
export const correction = z
  .object({
    line: z.number().int().positive(),
    date: day,
    amount: z.string().min(1).max(30),
    description: z.string().max(160).trim().min(1),
  })
  .strict();
export const reprocessSchema = z
  .object({ corrections: z.array(correction).min(1).max(5000) })
  .strict();
export const operationsSchema = z
  .object({
    requestId: z.string().uuid(),
    fileName: z.string().max(200).trim().min(1),
    content: z.string().min(1).max(4_000_000),
    accountId: z.string().uuid(),
    apply: z.boolean(),
    delimiter: z.enum([",", ";", "\t", "|"]).optional(),
    hasHeader: z.boolean(),
    skipRows,
    dateFormat: csvOptions.shape.dateFormat,
    decimalSeparator: z.enum([",", "."]),
    mapping: z
      .object({
        date: column,
        ticker: column,
        type: column,
        quantity: column,
        price: column,
        costs: column.nullable().optional(),
      })
      .strict(),
  })
  .strict();
