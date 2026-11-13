import { z } from "zod";

export const dismissSchema = z
  .object({ key: z.string().min(1).max(400), signature: z.string().max(400) })
  .strict();
