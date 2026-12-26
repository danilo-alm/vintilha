"use client";

import { useLocale, useTranslations } from "next-intl";
import { ColumnsChart } from "@/components/financial/columns-chart";
import { formatMoney } from "@/lib/format-money";
import { useMonthName } from "@/lib/use-day-month";
import type { PayeeDetail } from "../read-models/payees";

/** The money with one payee, month by month; both ways only when it went both ways. */
export function PayeeColumns({
  payee,
  height = 200,
  className,
}: {
  payee: Pick<PayeeDetail, "name" | "columns" | "figures">;
  height?: number;
  className?: string;
}) {
  const t = useTranslations("Payees");
  const locale = useLocale();
  const monthName = useMonthName();
  const sides = (["spent", "received"] as const).filter((side) =>
    payee.figures.some((figure) => figure === side),
  );
  if (payee.columns.length < 2 || !sides.length) return null;
  return (
    <ColumnsChart
      className={className}
      height={height}
      barWidth={sides.length > 1 ? 14 : 22}
      fills={sides.map((side) =>
        side === "received" ? "income" : sides.length > 1 ? "expense" : "trail",
      )}
      label={t("chart", { name: payee.name })}
      columns={payee.columns.map((column, index) => ({
        key: column.month,
        label: monthName(column.month, "short"),
        values: sides.map((side) => column[side]),
        current: index === payee.columns.length - 1,
        name: `${monthName(column.month)}: ${sides
          .map(
            (side) => `${t(side)} ${formatMoney(column[side], locale, "BRL")}`,
          )
          .join(", ")}`,
      }))}
    />
  );
}
