import { z } from "zod";
import { day } from "@/modules/transactions/contracts/validation";

const signedMoney = z
  .string()
  .regex(/^-?(0|[1-9]\d{0,11})(\.\d{1,2})?$/)
  .transform((value) => {
    const [whole, fraction = ""] = value.split(".");
    const text = `${whole}.${fraction.padEnd(2, "0")}`;
    return text === "-0.00" ? "0.00" : text;
  });
export const referenceSchema = z
  .object({
    version: z.number().int().positive().nullable(),
    date: day,
    amount: signedMoney,
    note: z
      .string()
      .max(300)
      .trim()
      .refine((value) => !/[\u0000-\u001f\u007f]/u.test(value)),
  })
  .strict();
export type ReferenceInput = z.infer<typeof referenceSchema>;
