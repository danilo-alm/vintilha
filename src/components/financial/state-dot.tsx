import { cn } from "@/lib/utils";

export type DotState = "done" | "plan" | "today" | "late";

const looks: Record<DotState, string> = {
  done: "bg-trail",
  plan: "border-2 border-trail bg-card",
  today: "bg-today ring-3 ring-primary-soft",
  late: "bg-danger",
};

/** Full happened, hollow is expected, violet is where one is. The text beside it says the same. */
export function StateDot({
  state,
  size = 10,
  className,
}: {
  state: DotState;
  size?: 8 | 10 | 12;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      data-state-dot={state}
      className={cn(
        "block shrink-0 rounded-full forced-color-adjust-none",
        size === 8 ? "size-2" : size === 10 ? "size-2.5" : "size-3",
        looks[state],
        className,
      )}
    />
  );
}

/** Installments or steps in a row: how many are behind, which one is now, how many are to come. */
export function StateSteps({
  current,
  count,
  size = 8,
}: {
  current: number;
  count: number;
  size?: 8 | 10 | 12;
}) {
  // Too many to tell apart become one bar.
  if (count > 24)
    return (
      <span
        aria-hidden="true"
        className="block h-1.5 w-full overflow-hidden rounded-full bg-track"
      >
        <span
          className="block h-full rounded-full bg-trail"
          style={{ width: `${(current / count) * 100}%` }}
        />
      </span>
    );
  return (
    <span
      aria-hidden="true"
      className="flex w-full items-center"
      style={{ maxWidth: count * 34 }}
    >
      {Array.from({ length: count }, (_, index) => {
        const number = index + 1;
        return (
          <span
            key={number}
            className={cn("flex items-center", index > 0 && "min-w-0 flex-1")}
          >
            {index > 0 && (
              <span
                className={cn(
                  "h-0.5 min-w-0 flex-1",
                  index < current ? "bg-trail" : "trail-dotted",
                )}
              />
            )}
            <StateDot
              size={size}
              state={
                number === current
                  ? "today"
                  : number < current
                    ? "done"
                    : "plan"
              }
            />
          </span>
        );
      })}
    </span>
  );
}
