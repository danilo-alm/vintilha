import { useFormatter, useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

const order = ["imported", "duplicate", "skipped", "rejected"] as const;
export type BatchCountValues = Record<(typeof order)[number], number>;

/** The four outcomes of a file, in one fixed order so batches read the same everywhere. */
export function BatchCounts({ counts }: { counts: BatchCountValues }) {
  const t = useTranslations("Imports");
  const format = useFormatter();
  return (
    <div className="@container">
      <dl className="grid grid-cols-2 gap-2 @[18.5rem]:grid-cols-4">
        {order.map((key) => (
          <div key={key} className="flex min-w-0 flex-col-reverse">
            <dt className="truncate text-xs leading-4 text-muted-foreground">
              {t(`count_${key}`)}
            </dt>
            <dd
              className={cn(
                "text-base leading-6 font-semibold tabular-nums",
                counts[key] === 0 && "font-medium text-muted-foreground",
                key === "rejected" && counts[key] > 0 && "text-danger",
              )}
            >
              {format.number(counts[key])}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
