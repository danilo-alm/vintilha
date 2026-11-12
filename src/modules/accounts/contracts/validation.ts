import { z } from "zod";
import { accountTypes } from "../domain/account";
import { institutions } from "@/modules/institutions/catalog";
import { currencies } from "@/modules/currencies/domain/fx";

export const accountRequestIdSchema = z.string().uuid();

export const accountDetailsSchema = z
  .object({
    nickname: z
      .string()
      .max(80)
      .trim()
      .min(1)
      .refine((value) => !/[\u0000-\u001f\u007f]/u.test(value)),
    institutionId: z
      .string()
      .refine((id) => institutions.some((item) => item.id === id))
      .nullable(),
    type: z.enum(accountTypes),
    currency: z.enum(currencies),
    favorite: z.boolean(),
    maskedIdentifier: z
      .string()
      .regex(/^\d{2,6}(-[\dXx])?$/)
      .nullable()
      .optional(),
  })
  .strict();

export const accountChangeSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("edit"),
      version: z.number().int().positive(),
      details: accountDetailsSchema,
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

export const accountOrderSchema = z
  .array(
    z.object({ id: z.string().uuid(), version: z.number().int().positive() }),
  )
  .min(1)
  .max(200);
