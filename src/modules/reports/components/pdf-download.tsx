"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { FileDown, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/lib/use-hydrated";
import {
  MutationError,
  type MutationFailure,
} from "@/modules/transactions/components/mutation";

type PdfStatus = "pending" | "processing" | "ready" | "failed";
type ActionStatus = "idle" | "requesting" | PdfStatus | "delayed";

function pdfStatus(value: unknown): PdfStatus {
  if (value && typeof value === "object" && "status" in value) {
    const status = value.status;
    if (
      status === "pending" ||
      status === "processing" ||
      status === "ready" ||
      status === "failed"
    )
      return status;
  }
  throw new Error("Invalid PDF status");
}

function responseFailure(status: number): MutationFailure {
  return status === 401
    ? "unauthenticated"
    : status === 404
      ? "notFound"
      : status === 429
        ? "capacity"
        : "unavailable";
}

/** A locale/version change starts a separate action and cancels the previous poll. */
export function PdfDownload({ versionId }: { versionId: string }) {
  const locale = useLocale() === "en" ? "en" : "pt-BR";
  return (
    <PdfAction
      key={`${versionId}:${locale}`}
      versionId={versionId}
      locale={locale}
    />
  );
}

function PdfAction({
  versionId,
  locale,
}: {
  versionId: string;
  locale: "pt-BR" | "en";
}) {
  const t = useTranslations("ReportsUI");
  const hydrated = useHydrated();
  const [status, setStatus] = useState<ActionStatus>("idle");
  const [error, setError] = useState<MutationFailure | null>(null);
  const request = useRef<AbortController | null>(null);
  const baseUrl = `/api/reports/versions/${encodeURIComponent(versionId)}/pdf`;
  const busy = status === "pending" || status === "processing";
  const pending = busy || status === "requesting";

  useEffect(() => () => request.current?.abort(), []);

  useEffect(() => {
    if (!busy) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let attempts = 0;
    const poll = async () => {
      try {
        const response = await fetch(`${baseUrl}/status?locale=${locale}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        if (!response.ok) {
          setError(responseFailure(response.status));
          setStatus("failed");
          return;
        }
        const next = pdfStatus(await response.json());
        if (controller.signal.aborted) return;
        setStatus(next);
        if (next === "failed") setError("unavailable");
        if (next === "pending" || next === "processing") {
          if (++attempts < 80) timer = setTimeout(poll, 1500);
          else setStatus("delayed");
        }
      } catch {
        if (!controller.signal.aborted) {
          setError("unavailable");
          setStatus("failed");
        }
      }
    };
    timer = setTimeout(poll, 1500);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [baseUrl, busy, locale]);

  async function prepare() {
    if (pending || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setError(null);
    setStatus("requesting");
    try {
      const response = await fetch(baseUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale }),
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (!response.ok) {
        setError(responseFailure(response.status));
        setStatus("failed");
        return;
      }
      const next = pdfStatus(await response.json());
      if (controller.signal.aborted) return;
      setStatus(next);
      if (next === "failed") setError("unavailable");
    } catch {
      if (!controller.signal.aborted) {
        setError("unavailable");
        setStatus("failed");
      }
    } finally {
      request.current = null;
    }
  }

  return (
    <div className="flex min-w-0 flex-col items-start gap-1">
      {status === "ready" ? (
        <Button asChild variant="outline" size="sm">
          <a href={`${baseUrl}?locale=${locale}`} download>
            <FileDown aria-hidden="true" />
            {t("downloadPdf")}
          </a>
        </Button>
      ) : (
        <Button
          variant="outline"
          size="sm"
          disabled={!hydrated || pending}
          aria-busy={pending}
          onClick={prepare}
        >
          {pending ? (
            <LoaderCircle
              aria-hidden="true"
              className="animate-spin motion-reduce:animate-none"
            />
          ) : (
            <FileDown aria-hidden="true" />
          )}
          {pending
            ? t("pdfPreparing")
            : status === "failed" || status === "delayed"
              ? t("pdfRetry")
              : t("pdfPrepare")}
        </Button>
      )}
      <p
        role="status"
        className={
          status === "delayed"
            ? "max-w-64 text-xs leading-4 text-muted-foreground"
            : "sr-only"
        }
      >
        {status === "ready"
          ? t("pdfReady")
          : pending
            ? t("pdfPreparing")
            : status === "delayed"
              ? t("pdfDelayed")
              : ""}
      </p>
      <div className="max-w-64">
        <MutationError
          error={error}
          reviewHref="/app/reports"
          message={error === "unavailable" ? t("pdfFailed") : null}
        />
      </div>
    </div>
  );
}
