import { useTranslations } from "next-intl";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { Sum } from "./sum";

/** Made-up figures that close to the cent; `tests/unit/landing-copy.test.ts` adds them up. */
export const exampleNetWorth = {
  lines: [
    { key: "positionCash", value: "18420.75" },
    { key: "positionInvestments", sign: "plus", value: "64312.48" },
    { key: "positionGoods", sign: "plus", value: "52000.00" },
    { key: "positionDebts", sign: "minus", value: "23840.66" },
  ],
  total: "110892.57",
} as const;

/** The overview's own sum, in display size, for who has not signed in yet. */
export function ExampleSum() {
  const t = useTranslations("OverviewExtras");
  const common = useTranslations("Common");
  return (
    <Sum
      size="display"
      lines={exampleNetWorth.lines.map((line) => ({
        key: line.key,
        sign: "sign" in line ? line.sign : undefined,
        // The overview's own label does not fit beside the figure on the narrowest phone.
        label:
          line.key === "positionDebts" ? common("exampleDebts") : t(line.key),
        value: <MoneyValue value={line.value} />,
      }))}
      total={{
        label: t("positionTotal"),
        value: <MoneyValue value={exampleNetWorth.total} />,
      }}
    />
  );
}
