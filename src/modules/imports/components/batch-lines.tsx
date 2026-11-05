import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { ChevronRight } from "lucide-react";
import { MoneyValue } from "@/modules/transactions/components/money-value";

export interface BatchLine {
  line: number;
  date: string | null;
  amount: string | null;
  description: string;
  payee: string;
  href: string | null;
}

/** Lines the batch already resolved, each linked to the record it created when there is one. */
export function BatchLines({
  lines,
  currency,
}: {
  lines: BatchLine[];
  currency: string;
}) {
  const t = useTranslations("Imports");
  const format = useFormatter();
  return (
    <ul className="max-h-[min(70vh,40rem)] divide-y divide-divider overflow-y-auto">
      {lines.map((line) => {
        const body = (
          <>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] leading-5 font-medium [overflow-wrap:anywhere]">
                {line.description || t("descriptionMissing")}
              </span>
              <span className="block text-xs leading-4 text-muted-foreground [overflow-wrap:anywhere]">
                {line.date &&
                  `${format.dateTime(new Date(`${line.date}T12:00:00Z`), {
                    dateStyle: "medium",
                    timeZone: "UTC",
                  })} · `}
                {t("lineNumber", { number: line.line })}
                {line.payee && ` · ${line.payee}`}
              </span>
            </span>
            {line.amount !== null && (
              <span className="shrink-0 text-[13px] leading-5 font-semibold">
                <MoneyValue
                  value={line.amount}
                  currency={currency}
                  tone="auto"
                />
              </span>
            )}
          </>
        );
        return (
          <li key={line.line}>
            {line.href ? (
              <Link
                href={line.href}
                className="flex min-h-11 min-w-0 items-start gap-3 px-3.5 py-2.5 transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
              >
                {body}
                <ChevronRight
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                />
              </Link>
            ) : (
              <div className="flex min-w-0 items-start gap-3 px-3.5 py-2.5">
                {body}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
