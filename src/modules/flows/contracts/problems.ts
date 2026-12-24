import type { ZodType } from "zod";

/**
 * Asks the contract the server applies which of the answers it would refuse, so a form never keeps
 * its own copy of the rules. `fields` says which question each part of the payload came from, by
 * path ("creditLimit", "debt.nextDue"). A refusal no field explains comes under "".
 */
export function contractProblems(
  schema: ZodType,
  payload: unknown,
  fields: Readonly<Record<string, string>> = {},
): string[] {
  const parsed = schema.safeParse(payload);
  if (parsed.success) return [];
  return [
    ...new Set(
      parsed.error.issues.map(({ path }) => {
        const whole = path.join(".");
        return fields[whole] ?? fields[String(path[0] ?? "")] ?? whole;
      }),
    ),
  ];
}
