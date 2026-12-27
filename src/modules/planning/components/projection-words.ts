import { useFormatter, useTranslations } from "next-intl";
import { useDayMonth } from "@/lib/use-day-month";
import { useInvoiceTitle } from "@/modules/cards/components/invoice-title";
import { addDays } from "../domain/calendar";
import type { projectionPage } from "../read-models/pages";

type Page = ReturnType<typeof projectionPage>;

/** The names that the projection gives to its date, to its period and to each line of the sum. */
export function useProjectionWords() {
  const p = useTranslations("Plans");
  const format = useFormatter();
  const day = useDayMonth();
  const invoice = useInvoiceTitle();
  return ({ view, cards }: Pick<Page, "view" | "cards">) => {
    const { lines, today, projection } = view;
    const { until } = projection;
    const salary = String(
      lines.some(
        ({ kind, name }) =>
          kind === "income" && /^(sal[áa]rio|salary)\b/iu.test(name ?? ""),
      ),
    );
    return {
      longDay: format.dateTime(new Date(`${until}T12:00:00Z`), {
        day: "numeric",
        month: "long",
        ...(until.startsWith(today.slice(0, 4)) || until <= addDays(today, 60)
          ? {}
          : { year: "numeric" }),
        timeZone: "UTC",
      }),
      /** The period that ends by itself: at the next income, or in 30 days without one. */
      usual: view.nextIncome
        ? p("untilIncome", { salary })
        : p("inDays", { days: 30 }),
      until:
        view.automaticUntil && view.nextIncome
          ? p("untilIncome", { salary })
          : p("untilShort", { date: day(until) }),
      line(line: (typeof lines)[number]) {
        if (
          line.refId === null ||
          (line.name === null && line.kind !== "invoice")
        )
          return p(`many_${line.kind}`, { count: line.count });
        const name =
          line.kind === "invoice"
            ? invoice(
                cards.find(({ id }) => id === line.refId)?.institutionId ??
                  null,
              )
            : (line.name ?? "");
        return line.date
          ? p("lineOn", { name, date: day(line.date) })
          : p("lineTimes", { name, count: line.count });
      },
    };
  };
}
