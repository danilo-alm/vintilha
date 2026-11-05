import { cn } from "@/lib/utils";

/** Accepts an already localized value. Formatting and data ownership stay outside. */
export function Amount({
  value,
  hidden,
  hiddenLabel,
  className,
}: {
  value: string;
  hidden: boolean;
  hiddenLabel: string;
  className?: string;
}) {
  // Where a tile too narrow for a large amount may wrap: never inside the number.
  const [, currency = "", number = value] = /^(\D*)(.*)$/su.exec(value) ?? [];
  return (
    <span className={cn("money", className)} data-amount>
      {hidden ? (
        <>
          <span aria-hidden="true">••••</span>
          <span className="sr-only">{hiddenLabel}</span>
        </>
      ) : (
        <>
          {currency}
          <wbr />
          {number}
        </>
      )}
    </span>
  );
}
