import { z } from "zod";
import { day } from "@/modules/transactions/contracts/validation";
import { Money } from "@/modules/transactions/domain/ledger";

const signed = z
  .string()
  .regex(/^-?(0|[1-9]\d{0,11})(\.\d{1,2})?$/)
  .transform((value) => new Money(value).toFixed(2));
const text = (max: number) =>
  z
    .string()
    .max(max)
    .trim()
    .refine((v) => !/[\u0000-\u001f\u007f]/u.test(v));
export const startSchema = z
  .object({
    requestId: z.string().uuid(),
    accountId: z.string().uuid(),
    from: day,
    to: day,
    statementBalance: signed,
    note: text(300).default(""),
  })
  .strict()
  .refine((v) => v.from <= v.to, { path: ["to"] });
export const versioned = z
  .object({ version: z.number().int().positive() })
  .strict();
export const adjustSchema = z
  .object({
    version: z.number().int().positive(),
    justification: text(300),
  })
  .strict();
