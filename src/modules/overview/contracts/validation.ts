import { z } from "zod";

export const overviewQuerySchema = z
  .object({
    /** Month to look at; defaults to the current one. */
    month: z
      .string()
      .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
      .optional(),
    accountIds: z.array(z.string().uuid()).max(100).optional(),
  })
  .strict();
