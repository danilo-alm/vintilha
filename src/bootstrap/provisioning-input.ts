import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { z } from "zod";
import {
  ProvisioningFailure,
  type ProvisioningProblem,
} from "@/modules/access/application/provisioning";

const record = z.object({
  email: z.email(),
  name: z.string().trim().min(1).max(80),
  password: z.string().min(12).max(128),
});
export type ProvisioningRecord = z.infer<typeof record>;
type Field = keyof ProvisioningRecord;

function problemWith(field: Field, value: unknown): ProvisioningProblem | null {
  const result = record.shape[field].safeParse(value);
  if (result.success) return null;
  if (field === "email") return "emailInvalid";
  if (field === "name") return "nameInvalid";
  if (typeof value !== "string" || value === "") return "passwordRequired";
  return result.error.issues[0]?.code === "too_big"
    ? "passwordTooLong"
    : "passwordTooShort";
}

export function validateProvisioningInput(input: unknown): ProvisioningRecord {
  const result = record.safeParse(input);
  if (result.success) return result.data;
  const values = (input ?? {}) as Partial<Record<Field, unknown>>;
  throw new ProvisioningFailure(
    (Object.keys(record.shape) as Field[]).flatMap(
      (field) => problemWith(field, values[field]) ?? [],
    ),
  );
}

export type ProvisioningPrompts = Record<Field | "confirmation", string> & {
  explain: (problem: ProvisioningProblem) => string;
};

/**
 * Asks for the account in the terminal. The password is never echoed and is typed twice; an
 * invalid answer is asked again. Piped input answers the same questions, one line each and without
 * the confirmation, and stops at the first invalid one.
 */
export async function askProvisioningInput(
  prompts: ProvisioningPrompts,
  input: NodeJS.ReadableStream & { isTTY?: boolean },
  output: NodeJS.WritableStream,
): Promise<ProvisioningRecord> {
  const interactive = input.isTTY === true;
  let hidden = false;
  // The terminal echoes through here, which is what keeps the password off the screen.
  const screen = new Writable({
    write(chunk, _encoding, done) {
      if (!hidden) output.write(chunk);
      done();
    },
  });
  const terminal = createInterface({
    input,
    output: screen,
    terminal: interactive,
    historySize: 0,
  });
  // One reader for every question: a second one would lose the lines already buffered.
  const lines = terminal[Symbol.asyncIterator]();
  const ask = async (question: Field | "confirmation") => {
    const secret = question === "password" || question === "confirmation";
    if (interactive && secret) output.write(prompts[question]);
    else if (interactive) {
      terminal.setPrompt(prompts[question]);
      terminal.prompt();
    }
    hidden = secret;
    const line = await lines.next();
    hidden = false;
    if (interactive && (secret || line.done)) output.write("\n");
    // Ctrl+C, Ctrl+D or the end of piped input.
    if (line.done) throw new ProvisioningFailure(["cancelled"]);
    return secret ? line.value : line.value.trim();
  };
  const answer = async (field: Field) => {
    for (;;) {
      const value = await ask(field);
      let problem = problemWith(field, value);
      if (
        !problem &&
        field === "password" &&
        interactive &&
        (await ask("confirmation")) !== value
      )
        problem = "passwordMismatch";
      if (!problem) return value;
      if (!interactive) throw new ProvisioningFailure([problem]);
      output.write(`${prompts.explain(problem)}\n`);
    }
  };
  try {
    return validateProvisioningInput({
      email: await answer("email"),
      name: await answer("name"),
      password: await answer("password"),
    });
  } finally {
    terminal.close();
  }
}
