import { useFormatter, useTranslations } from "next-intl";
import { MoneyValue } from "@/modules/transactions/components/money-value";

/** Made-up entries that add up to the total; `tests/unit/landing-copy.test.ts` checks the sum. */
export const exampleEntries = {
  total: "642.18",
  entries: [
    { key: "fair", date: "2026-12-19", account: "wallet", value: "86.40" },
    { key: "bakery", date: "2026-12-16", account: "everyday", value: "47.30" },
    {
      key: "groceries",
      date: "2026-12-12",
      account: "everyday",
      value: "293.58",
    },
    {
      key: "groceries",
      date: "2026-12-05",
      account: "everyday",
      value: "214.90",
    },
  ],
} as const;

/** The entry the trail arrives at: the one a reader would want to check. */
const arrival = 2;

/**
 * A total tied to its entries by the brand's trail, the only one on the page. Every row has the same
 * height (`--row`), which is what lets a plain border end exactly at the entry it points to.
 */
export function OriginTrail() {
  const t = useTranslations("Landing.origin");
  const format = useFormatter();
  const day = (date: string) =>
    format.dateTime(new Date(`${date}T12:00:00Z`), {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
  return (
    <figure
      style={{ "--row": "4.75rem", "--arrival": arrival + 0.5 } as object}
      className="mt-10 lg:mt-14"
    >
      <div className="lg:grid lg:grid-cols-12 lg:gap-x-6">
        <div className="lg:col-span-4 lg:flex lg:items-start lg:gap-x-4">
          <div>
            <p className="text-[17px] leading-6 text-muted-foreground">
              {t("total")}
            </p>
            <p className="text-[2.5rem] leading-[3rem] font-semibold tracking-[-0.025em] lg:text-5xl lg:leading-[3.25rem]">
              <MoneyValue value={exampleEntries.total} />
            </p>
          </div>
          {/* From the middle of the total, across the gutter and down to the entry. */}
          <span
            aria-hidden="true"
            className="relative mt-[3.125rem] -mr-3.5 hidden flex-1 rounded-tr-xl border-t-[3px] border-r-[3px] border-primary lg:block"
            style={{ height: "calc(var(--row) * var(--arrival) - 3.125rem)" }}
          >
            <span className="absolute -right-[7px] -bottom-1.5 size-[11px] rounded-full bg-primary" />
          </span>
        </div>
        <div className="relative mt-6 pl-7 lg:col-span-8 lg:mt-0 lg:pl-0">
          <span
            aria-hidden="true"
            className="absolute -top-4 left-0.5 w-5 rounded-bl-xl border-b-[3px] border-l-[3px] border-primary lg:hidden"
            style={{ height: "calc(var(--row) * var(--arrival) + 1rem)" }}
          >
            <span className="absolute -right-1 -bottom-[7px] size-[11px] rounded-full bg-primary" />
          </span>
          <ul>
            {exampleEntries.entries.map((entry) => (
              <li
                key={entry.date}
                className="flex h-[var(--row)] items-center gap-x-4 border-b border-divider pl-1.5 first:border-t lg:pl-2"
              >
                <time
                  dateTime={entry.date}
                  className="hidden w-20 shrink-0 text-base text-muted-foreground tabular-nums sm:block"
                >
                  {day(entry.date)}
                </time>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[17px] leading-6 font-medium">
                    {t(entry.key)}
                  </span>
                  <span className="flex gap-x-3 text-sm leading-5 text-muted-foreground">
                    <time dateTime={entry.date} className="shrink-0 sm:hidden">
                      {day(entry.date)}
                    </time>
                    <span className="truncate">{t(entry.account)}</span>
                    <span className="hidden sm:inline">{t("category")}</span>
                  </span>
                </span>
                <span className="shrink-0 text-[17px] font-medium">
                  <MoneyValue value={entry.value} />
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </figure>
  );
}
