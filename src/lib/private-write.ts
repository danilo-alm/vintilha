import { dropDraft, keepDraft, readDraft } from "./flow-draft";

/** What a person is told when a write is refused; the texts are in `LedgerFlow`. */
export type MutationFailure =
  | "invalid"
  | "conflict"
  | "unauthenticated"
  | "notFound"
  | "capacity"
  | "unavailable";

export const failureOf = (status: number): MutationFailure =>
  (
    ({
      400: "invalid",
      401: "unauthenticated",
      404: "notFound",
      409: "conflict",
      429: "capacity",
    }) as const
  )[status as 400] ?? "unavailable";

/** Sends a write; `recover` reads a refusal that means the write had in fact been done before. */
export type SendWrite = (
  url: string,
  method: string,
  body: unknown,
  headers?: Record<string, string>,
  recover?: (response: Response) => Promise<object | null>,
) => Promise<any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/**
 * Creates an item that takes `id` as its own. When an answer is lost on the way, sending the same
 * content again finds the item already there and answers `{}` instead of creating a second one.
 * If the content changed meanwhile, the conflict is shown: the saved item is not the one typed.
 */
export async function createOnce(
  owner: object,
  send: SendWrite,
  url: string,
  body: unknown,
  id: string,
) {
  const draft = `sent:${id}`;
  const content = JSON.stringify(body);
  const unanswered = readDraft<string>(owner, draft);
  if (unanswered === undefined) keepDraft(owner, draft, content);
  const result = await send(
    url,
    "POST",
    body,
    { "X-Entity-Ids": id },
    async (response) => {
      // Refused for good: this attempt left nothing behind.
      if (response.status < 500 && unanswered === undefined)
        dropDraft(owner, draft);
      if (response.status !== 409 || unanswered !== content) return null;
      const failure = await response.json().catch(() => null);
      return failure?.current?.id === id ? {} : null;
    },
  );
  if (result) dropDraft(owner, draft);
  return result;
}
