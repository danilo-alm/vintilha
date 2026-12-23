"use client";
import { useLocale, useTranslations } from "next-intl";
import { withMinusSign } from "@/lib/format-money";
import { Amount } from "@/components/financial/amount";
import { useFinancialPrivacy } from "@/components/financial/privacy-provider";
import { cn } from "@/lib/utils";
import { formatDecimal } from "./format-decimal";

/** Quantities and rates are private too: exact decimal in the locale, hidden with the amounts. */
export function DecimalValue({
  value,
  className,
}: {
  value: string;
  className?: string;
}) {
  const locale = useLocale();
  const t = useTranslations("Common");
  const { hidden } = useFinancialPrivacy();
  return (
    <Amount
      value={formatDecimal(value, locale)}
      hidden={hidden}
      hiddenLabel={t("hiddenValue")}
      className={className}
    />
  );
}

/**
 * Decimal fraction such as "0.210000" read as a percentage. The conversion only formats this one
 * number for display. D-37: null renders as a neutral zero and the page says what is missing.
 */
export function PercentValue({
  value,
  tone,
  className,
}: {
  value: string | null;
  tone?: "auto";
  className?: string;
}) {
  const locale = useLocale();
  const t = useTranslations("Common");
  const { hidden } = useFinancialPrivacy();
  const format = new Intl.NumberFormat(locale, {
    style: "percent",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (value === null)
    return (
      <span data-zero-state className={cn("text-muted-foreground", className)}>
        <Amount
          value={format.format(0)}
          hidden={hidden}
          hiddenLabel={t("hiddenValue")}
        />
        <span className="sr-only"> ({t("notCalculated")})</span>
      </span>
    );
  return (
    <Amount
      value={withMinusSign(format.format(Number(value)))}
      hidden={hidden}
      hiddenLabel={t("hiddenValue")}
      className={cn(
        tone === "auto" && value.startsWith("-") && "text-danger",
        className,
      )}
    />
  );
}
