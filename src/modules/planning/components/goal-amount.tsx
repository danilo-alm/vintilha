"use client";

import { useTranslations } from "next-intl";
import { MoneyValue } from "@/modules/transactions/components/money-value";

/** "R$ 500,00 de R$ 2.000,00": what is set aside and the target, when the goal has one. */
export function GoalAmount({
  reserved,
  target,
  className,
}: {
  reserved: string;
  target: string | null;
  /** Classes for the amount set aside. */
  className?: string;
}) {
  const t = useTranslations("PlanningExtras");
  return (
    <>
      <MoneyValue value={reserved} tone="auto" className={className} />
      {target !== null && (
        <span className="text-muted-foreground">
          {" "}
          {t("of")} <MoneyValue value={target} />
        </span>
      )}
    </>
  );
}
