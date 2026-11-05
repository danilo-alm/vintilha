"use client";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { BatchCounts, type BatchCountValues } from "./batch-counts";

/** Outcome of the confirmed file and the places where it needs follow-up. */
export function ResultStep({
  counts,
  batchId,
  targetHref,
  targetLabel,
  showReview,
  onAgain,
}: {
  counts: BatchCountValues;
  batchId: string | null;
  targetHref: string;
  targetLabel: string;
  showReview: boolean;
  onAgain: () => void;
}) {
  const t = useTranslations("Imports");
  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <BatchCounts counts={counts} />
      {showReview && (
        <Notice role="note">
          {t("resultReviewNote")}{" "}
          <Link
            href="/app/review"
            className="font-medium text-primary hover:underline"
          >
            {t("resultReviewAction")}
          </Link>
        </Notice>
      )}
      {!batchId && counts.rejected > 0 && (
        <Notice role="note">{t("resultOperationsRejected")}</Notice>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {batchId && (
          <Button asChild variant={counts.rejected > 0 ? "default" : "outline"}>
            <Link href={`/app/imports/${batchId}`}>
              {counts.rejected > 0
                ? t("resultFixRejected", { count: counts.rejected })
                : t("resultOpenBatch")}
            </Link>
          </Button>
        )}
        <Button
          asChild
          variant={batchId && counts.rejected > 0 ? "outline" : "default"}
        >
          <Link href={targetHref}>{targetLabel}</Link>
        </Button>
        <Button variant="ghost" onClick={onAgain}>
          {t("newImport")}
        </Button>
      </div>
    </div>
  );
}
