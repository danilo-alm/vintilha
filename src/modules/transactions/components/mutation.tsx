"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { useFormDialog } from "@/components/ui/form-dialog-context";
import { confirmWrite } from "@/lib/confirmed-write";
import { dropDraft, keepDraft, readDraft } from "@/lib/flow-draft";
import {
  handlePrivateSessionFailure,
  useEntityStore,
} from "@/lib/private-query-client";
export type MutationFailure =
  | "invalid"
  | "conflict"
  | "unauthenticated"
  | "notFound"
  | "capacity"
  | "unavailable";
export function useMutation() {
  const dialog = useFormDialog();
  const queryClient = useQueryClient();
  const entities = useEntityStore();
  const lock = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<MutationFailure | null>(null);
  async function send(
    url: string,
    method: string,
    body: unknown,
    headers?: Record<string, string>,
    /** Given a failed answer, returns the result when the write had in fact been done before. */
    recover?: (response: Response) => Promise<object | null>,
  ) {
    if (lock.current) return null;
    lock.current = true;
    setPending(true);
    dialog?.setPending(true);
    setError(null);
    try {
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        const recovered = await recover?.(response.clone());
        if (recovered) {
          await confirmWrite(queryClient, undefined, entities);
          return recovered;
        }
        const failureBody =
          response.status === 403
            ? await response
                .clone()
                .json()
                .catch(() => null)
            : null;
        handlePrivateSessionFailure(
          queryClient,
          response.status,
          failureBody?.error,
        );
        setError(
          (
            {
              400: "invalid",
              401: "unauthenticated",
              404: "notFound",
              409: "conflict",
              429: "capacity",
            } as const
          )[response.status as 400] ?? "unavailable",
        );
        return null;
      }
      const result = await response.json();
      await confirmWrite(queryClient, result?.sync, entities);
      return result;
    } catch {
      setError("unavailable");
      return null;
    } finally {
      lock.current = false;
      setPending(false);
      dialog?.setPending(false);
    }
  }
  /**
   * Creates an item that takes `id` as its own. When an answer is lost on the way, sending the same
   * content again finds the item already there and answers `{}` instead of creating a second one.
   * If the content changed meanwhile, the conflict is shown: the saved item is not the one typed.
   */
  async function create(url: string, body: unknown, id: string) {
    const draft = `sent:${id}`;
    const content = JSON.stringify(body);
    const unanswered = readDraft<string>(entities, draft);
    if (unanswered === undefined) keepDraft(entities, draft, content);
    const result = await send(
      url,
      "POST",
      body,
      { "X-Entity-Ids": id },
      async (response) => {
        // Refused for good: this attempt left nothing behind.
        if (response.status < 500 && unanswered === undefined)
          dropDraft(entities, draft);
        if (response.status !== 409 || unanswered !== content) return null;
        const failure = await response.json().catch(() => null);
        return failure?.current?.id === id ? {} : null;
      },
    );
    if (result) dropDraft(entities, draft);
    return result;
  }
  return { pending, error, send, create };
}
export function MutationError({
  error,
  reviewHref,
  message,
}: {
  error: MutationFailure | null;
  reviewHref?: string;
  /** Specific explanation that replaces the generic text and its review link. */
  message?: string | null;
}) {
  const t = useTranslations("LedgerFlow");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error) ref.current?.focus();
  }, [error]);
  return error ? (
    <div
      ref={ref}
      tabIndex={-1}
      role="alert"
      className="rounded-lg bg-danger-soft p-3 text-[13px]"
    >
      <p className="text-danger">{message ?? t(error)}</p>
      {!message && (
        <Link
          className="mt-1 inline-flex min-h-11 items-center font-medium text-primary hover:underline pointer-fine:min-h-6"
          href={
            error === "unauthenticated"
              ? "/"
              : (reviewHref ?? "/app/transactions")
          }
        >
          {t("review")}
        </Link>
      )}
    </div>
  ) : null;
}
