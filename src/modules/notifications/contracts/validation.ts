import { z } from "zod";
import { notificationTypes } from "../domain/notifications";

const hour = z.number().int().min(0).max(23);
export const preferencesSchema = z
  .object({
    version: z.number().int().min(0),
    types: z
      .partialRecord(
        z.enum(notificationTypes),
        z
          .object({
            enabled: z.boolean(),
            frequency: z.enum(["immediate", "daily", "weekly"]),
          })
          .strict(),
      )
      .refine((types) =>
        notificationTypes.every(
          (type) => type === "report-pdf-ready" || types[type] !== undefined,
        ),
      ),
    digestHour: hour,
    digestWeekday: z.number().int().min(0).max(6),
    quietStart: hour.nullable(),
    quietEnd: hour.nullable(),
    mutedUntil: z.string().datetime().nullable(),
    dueSoonDays: z.number().int().min(1).max(30),
  })
  .strict();
