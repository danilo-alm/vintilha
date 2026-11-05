import { filtersQuery } from "@/modules/transactions/presentation/filters-query";
import type { ReactNode } from "react";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ChartNoAxesCombined,
  TrendingDown,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { getTranslations } from "next-intl/server";
import { MetricCard } from "@/components/financial/metric-card";
import type { Tone } from "@/components/ui/icon-tile";
import { cn } from "@/lib/utils";
import type { Ledger } from "../application/ledger";
import { MoneyValue } from "./money-value";

const metrics: Record<
  | "income"
  | "expense"
  | "result"
  | "transferIn"
  | "transferOut"
  | "cashMovement",
  { icon: LucideIcon; tone: Tone }
> = {
  income: { icon: ArrowDownLeft, tone: "success" },
  expense: { icon: ArrowUpRight, tone: "rose" },
  result: { icon: ChartNoAxesCombined, tone: "primary" },
  transferIn: { icon: ArrowLeftRight, tone: "sky" },
  transferOut: { icon: TrendingDown, tone: "amber" },
  cashMovement: { icon: Wallet, tone: "teal" },
};

export async function LedgerSummary({
  result,
  compact = false,
  leading,
}: {
  result: Awaited<ReturnType<Ledger["query"]>>;
  compact?: boolean;
  /** Tile placed before the metrics, sharing their grid (the overview's total balance). */
  leading?: ReactNode;
}) {
  const t = await getTranslations("LedgerFlow");
  const params = filtersQuery(result.filters);
  const keys = (Object.keys(metrics) as (keyof typeof metrics)[]).filter(
    (key) => !compact || ["income", "expense", "result"].includes(key),
  );
  return (
    <section aria-label={t("summary")}>
      <div
        className={cn(
          "grid grid-cols-2 gap-3",
          compact ? "lg:grid-cols-4" : "md:grid-cols-3 xl:grid-cols-6",
        )}
      >
        {leading}
        {keys.map((key) => {
          const query = new URLSearchParams(params);
          query.set("metric", key);
          const { icon, tone } = metrics[key];
          return (
            <MetricCard
              key={key}
              className={
                compact && key === "result"
                  ? "col-span-2 lg:col-span-1"
                  : undefined
              }
              label={t(key)}
              value={
                <MoneyValue
                  value={result.totals?.[key] ?? null}
                  tone={
                    key === "income" || key === "expense" ? undefined : "auto"
                  }
                />
              }
              icon={icon}
              tone={tone}
              href={`/app/transactions/evidence?${query}`}
              linkLabel={t("evidenceShort")}
              linkAriaLabel={t("evidenceOf", { label: t(key) })}
            />
          );
        })}
      </div>
    </section>
  );
}
