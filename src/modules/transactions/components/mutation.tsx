"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { useFormDialog } from "@/components/ui/form-dialog-context";
import { invalidatePrivateMutation } from "@/lib/private-query";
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
  async function send(url: string, method: string, body: unknown) {
    if (lock.current) return null;
    lock.current = true;
    setPending(true);
    dialog?.setPending(true);
    setError(null);
    try {
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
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
      // The write's own entities first; screens not on entities yet still refresh their reads.
      entities.applyWrite(result?.sync);
      await invalidatePrivateMutation(queryClient, url, method, body);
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
  return { pending, error, send };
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
