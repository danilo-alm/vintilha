import { useTranslations } from "next-intl";
import { Sum } from "@/components/financial/sum";
import { MoneyValue } from "@/modules/transactions/components/money-value";

/** Made-up figures, each rule closing to the cent; `tests/unit/landing-copy.test.ts` adds them up. */
export const exampleRules = [
  {
    key: "invoice",
    lines: [
      { key: "invoice.groceries", value: "214.90" },
      { key: "invoice.pharmacy", sign: "plus", value: "85.10" },
      { key: "invoice.payment", sign: "plus", value: "0.00" },
    ],
    total: "300.00",
  },
  {
    key: "transfer",
    lines: [
      { key: "transfer.in", value: "500.00" },
      { key: "transfer.out", sign: "minus", value: "500.00" },
    ],
    total: "0.00",
  },
  {
    key: "installments",
    lines: [
      { key: "installments.first", value: "33.34" },
      { key: "installments.second", sign: "plus", value: "33.33" },
      { key: "installments.third", sign: "plus", value: "33.33" },
    ],
    total: "100.00",
  },
] as const;

/** The Brazilian rules shown by the sums themselves instead of explained. */
export function RuleSums() {
  const t = useTranslations("Landing.rules");
  return (
    <ul className="mt-10 grid gap-x-16 gap-y-14 lg:mt-14 lg:grid-cols-3">
      {exampleRules.map(({ key, lines, total }) => (
        <li key={key} className="flex flex-col">
          <h3 className="mb-5 text-xl leading-7 font-semibold text-balance">
            {t(`${key}.title`)}
          </h3>
          {/* The totals of the three share a line, however many figures lead to them. */}
          <div className="mt-auto text-base [&_dl]:text-[17px]">
            <Sum
              lines={lines.map((line) => ({
                key: line.key,
                sign: "sign" in line ? line.sign : undefined,
                label: t(line.key),
                value: <MoneyValue value={line.value} />,
              }))}
              total={{
                label: t(`${key}.total`),
                value: <MoneyValue value={total} />,
              }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
