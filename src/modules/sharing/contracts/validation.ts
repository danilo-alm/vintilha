import { z } from "zod";
import { amount, day } from "@/modules/transactions/contracts/validation";
import { me, shareMethods } from "../domain/sharing";

const name = z
  .string()
  .max(80)
  .trim()
  .min(1)
  .refine((v) => !/[\u0000-\u001f\u007f]/u.test(v));
export const createSchema = z
  .object({
    requestId: z.string().uuid(),
    entryId: z.string().uuid().nullable(),
    description: z
      .string()
      .max(160)
      .trim()
      .min(1)
      .refine((value) => !/[\u0000-\u001f\u007f]/u.test(value)),
    date: day,
    total: amount,
    method: z.enum(shareMethods),
    paidBy: name,
    participants: z
      .array(
        z
          .object({
            person: name,
            value: z
              .string()
              .regex(/^\d{1,12}(\.\d{1,4})?$/)
              .nullable(),
          })
          .strict(),
      )
      .min(2)
      .max(30),
  })
  .strict();
export const settleSchema = z
  .object({
    requestId: z.string().uuid(),
    person: name,
    amount,
    accountId: z.string().uuid(),
    date: day,
  })
  .strict();
export const obligationSchema = z
  .object({
    requestId: z.string().uuid(),
    debtor: name,
    creditor: name,
    amount,
    date: day,
    description: z
      .string()
      .max(160)
      .trim()
      .min(1)
      .refine((value) => !/[\u0000-\u001f\u007f]/u.test(value)),
  })
  .strict()
  .refine((item) => (item.debtor === me) !== (item.creditor === me));
