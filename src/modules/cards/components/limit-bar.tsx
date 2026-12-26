"use client";
import { useTranslations } from "next-intl";
import { ShareBar } from "@/components/financial/share-bar";
import { Masked } from "@/components/ui/meter";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import type { CardsCollectionItem } from "../read-models/cards";

/** The limit in one bar: what is taken, with what is left and the whole under it. */
export function LimitBar({
  limit,
  estimate = false,
  className,
}: {
  limit: Pick<
    NonNullable<CardsCollectionItem["limit"]>,
    "available" | "limit" | "usedShare"
  >;
  /** Writes that it is an estimate, and how much is taken. */
  estimate?: boolean;
  className?: string;
}) {
  const t = useTranslations("Cards");
  const share = () => <Masked>{Math.round(limit.usedShare)}%</Masked>;
  return (
    <div className={className}>
      <ShareBar
        parts={[
          {
            key: "used",
            share: limit.usedShare,
            fill: limit.usedShare >= 90 ? "danger" : "trail",
          },
        ]}
      />
      <p className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-sm leading-5 max-[22.4rem]:text-[13px]">
        <span>
          {t.rich("limitLeft", {
            amount: () => <MoneyValue value={limit.available} tone="auto" />,
          })}
        </span>
        <span className="text-muted-foreground">
          {t.rich("limitWhole", {
            amount: () => <MoneyValue value={limit.limit} />,
          })}
        </span>
      </p>
      {estimate ? (
        <p className="mt-1.5 text-[13px] leading-[1.125rem] text-muted-foreground">
          {t.rich("limitEstimated", { share })}
        </p>
      ) : (
        <span className="sr-only">
          {t("limitUsed")}: {share()}
        </span>
      )}
    </div>
  );
}
