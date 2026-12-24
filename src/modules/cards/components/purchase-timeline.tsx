"use client";

import { useTranslations } from "next-intl";
import { useDayMonth } from "@/lib/use-day-month";
import { cn } from "@/lib/utils";
import { purchaseToday } from "../read-models/card-answers";

/** The two days of a card in real dates: what is bought today closes and is due when. */
export function PurchaseTimeline({
  closingDay,
  dueDay,
  today,
}: {
  closingDay: number;
  dueDay: number;
  today: string;
}) {
  const t = useTranslations("Cards");
  const day = useDayMonth();
  const dates = purchaseToday({ closingDay, dueDay }, today);
  const points = [
    { label: t("purchaseToday"), date: dates.today },
    { label: t("closesLabel"), date: dates.closing },
    { label: t("dueLabel"), date: dates.due },
  ];
  return (
    <ol
      aria-label={t("timeline")}
      className="mb-4 grid grid-cols-3 text-xs leading-4 text-muted-foreground"
    >
      {points.map(({ label, date }, index) => (
        <li
          key={label}
          className={cn(
            "relative pt-4.5",
            index === 1 && "text-center",
            index === 2 && "text-end",
          )}
        >
          <span
            aria-hidden="true"
            className="absolute inset-x-0 top-1 h-[3px] bg-data-soft"
          />
          <span
            aria-hidden="true"
            className={cn(
              "absolute top-0 size-[11px] rounded-full",
              index === 0 && "start-0 bg-data-2",
              index === 1 && "start-[calc(50%-5px)] bg-data-2",
              index === 2 && "end-0 bg-data-1",
            )}
          />
          {label}
          <time
            dateTime={date}
            className="block text-sm leading-5 font-semibold text-foreground"
          >
            {day(date)}
          </time>
        </li>
      ))}
    </ol>
  );
}
