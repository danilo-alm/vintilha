import { z } from "zod";
import { day } from "@/modules/transactions/contracts/validation";
import { reportTypes } from "../domain/state";

export const scheduleSchema = z
  .object({
    type: z.enum(reportTypes),
    frequency: z.enum(["weekly", "monthly"]),
    nextRun: day,
  })
  .strict();
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
export const closeSchema = z
  .object({ month, note: z.string().max(500).trim().default("") })
  .strict();
