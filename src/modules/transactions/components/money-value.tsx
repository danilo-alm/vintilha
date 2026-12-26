"use client";
import { useLocale, useTranslations } from "next-intl";
import { useFinancialPrivacy } from "@/components/financial/privacy-provider";
import { Amount } from "@/components/financial/amount";
import { formatMoney } from "@/lib/format-money";
import { cn } from "@/lib/utils";

export { formatMoney };
/**
 * D-37: a value that cannot be calculated renders as a neutral R$ 0,00 instead of placeholder
 * text. This is display only: domain and use cases keep `null`, totals never add it as zero, and
 * screen readers hear that it is not a calculated value. Pages pair it with the action that
 * resolves the gap (informing a balance reference, a quote...).
 */
export function MoneyValue({
  value,
  tone,
  currency = "BRL",
  signed = false,
  className,
}: {
  value: string | null;
  /** What comes in is written with a plus. */
  signed?: boolean;
  /** Foreign amounts show their own currency; totals arrive already converted to BRL. */
  currency?: string;
  /** "auto": negative reads as danger and exactly zero as neutral. "danger": bad without a sign. */
  tone?: "auto" | "danger";
  className?: string;
}) {
  const locale = useLocale();
  const t = useTranslations("Common");
  const { hidden } = useFinancialPrivacy();
  if (value === null)
    return (
      <span data-zero-state className={cn("text-muted-foreground", className)}>
        <Amount
          value={formatMoney("0.00", locale, currency)}
          hidden={hidden}
          hiddenLabel={t("hiddenValue")}
        />
        <span className="sr-only"> ({t("notCalculated")})</span>
      </span>
    );
  const zero = /^-?0+(\.0+)?$/.test(value);
  return (
    <Amount
      value={`${signed && !zero && !value.startsWith("-") ? "+" : ""}${formatMoney(value, locale, currency)}`}
      hidden={hidden}
      hiddenLabel={t("hiddenValue")}
      className={cn(
        // With values hidden, color must not reveal the sign or that a value is zero (RF-06).
        !hidden && tone === "auto" && zero && "text-muted-foreground",
        !hidden &&
          tone === "auto" &&
          value.startsWith("-") &&
          !zero &&
          "text-danger",
        !hidden && tone === "danger" && "text-danger",
        className,
      )}
    />
  );
}
