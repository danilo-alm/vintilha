"use client";
import { useTranslations } from "next-intl";
import { ShareBar } from "@/components/financial/share-bar";
import { Masked } from "@/components/ui/meter";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import type { CardsCollectionItem } from "../read-models/cards";

/** The limit in one bar: to pay, open and later installments, with what is left at the end. */
export function LimitBar({
  limit,
  bare = false,
  className,
}: {
  limit: NonNullable<CardsCollectionItem["limit"]>;
  /** Only the informed limit is written, when what is left is already the figure above. */
  bare?: boolean;
  className?: string;
}) {
  const t = useTranslations("Cards");
  const tight = limit.usedShare >= 90;
  return (
    <div className={className}>
      <ShareBar
        parts={[
          {
            key: "pending",
            share: limit.shares.pending,
            fill: tight ? "danger" : "1",
          },
          {
            key: "open",
            share: limit.shares.open,
            fill: tight ? "danger" : "2",
          },
          {
            key: "future",
            share: limit.shares.future,
            fill: tight ? "danger" : "2",
            planned: true,
          },
        ]}
      />
      <span className="sr-only">
        {t("limitUsed")}: <Masked>{Math.round(limit.usedShare)}%</Masked>
      </span>
      <p className="mt-1.5 text-[13px] leading-5 text-muted-foreground max-[22.4rem]:text-xs">
        {bare ? (
          t("limitOf")
        ) : (
          <>
            <MoneyValue
              value={limit.available}
              tone="auto"
              className="font-medium text-foreground"
            />{" "}
            {t("limitFree")}
          </>
        )}{" "}
        <MoneyValue value={limit.limit} />
      </p>
    </div>
  );
}
