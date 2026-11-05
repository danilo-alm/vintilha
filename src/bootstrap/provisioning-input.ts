import { z } from "zod";
import {
  ProvisioningFailure,
  type ProvisioningProblem,
} from "@/modules/access/application/provisioning";

const record = z
  .object({
    email: z.email(),
    name: z.string().trim().min(1).max(80),
    password: z.string().min(12).max(128),
  })
  .strict();
export type ProvisioningRecord = z.infer<typeof record>;

export function validateProvisioningInput(input: unknown): ProvisioningRecord {
  const result = record.safeParse(input);
  if (result.success) return result.data;
  const problems = result.error.issues.map((issue): ProvisioningProblem => {
    switch (issue.path[0]) {
      case "email":
        return "emailInvalid";
      case "name":
        return "nameInvalid";
      case "password": {
        if (
          typeof (input as Record<string, unknown>)?.password !== "string" ||
          (input as Record<string, unknown>).password === ""
        )
          return "passwordRequired";
        return issue.code === "too_big"
          ? "passwordTooLong"
          : "passwordTooShort";
      }
      default:
        return issue.code === "unrecognized_keys"
          ? "unknownFields"
          : "inputObject";
    }
  });
  throw new ProvisioningFailure([...new Set(problems)]);
}

/** Limit bytes and decode incrementally; JSON/Zod errors may contain secrets. */
export async function readProvisioningInput(
  source: AsyncIterable<string | Uint8Array>,
) {
  let text = "",
    size = 0;
  const decoder = new TextDecoder("utf-8", { fatal: true });
  try {
    for await (const chunk of source) {
      const bytes = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
      size += bytes.byteLength;
      if (size > 4096) throw new ProvisioningFailure(["inputTooLarge"]);
      try {
        text += decoder.decode(bytes, { stream: true });
      } catch {
        throw new ProvisioningFailure(["invalidJson"]);
      }
    }
    try {
      text += decoder.decode();
    } catch {
      throw new ProvisioningFailure(["invalidJson"]);
    }
  } catch (error) {
    if (error instanceof ProvisioningFailure) throw error;
    throw new ProvisioningFailure(["inputRead"]);
  }
  if (!text.trim()) throw new ProvisioningFailure(["emptyInput"]);
  let input: unknown;
  try {
    input = JSON.parse(text);
  } catch {
    throw new ProvisioningFailure(["invalidJson"]);
  }
  return validateProvisioningInput(input);
}
