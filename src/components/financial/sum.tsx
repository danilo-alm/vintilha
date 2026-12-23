import Link from "next/link";
import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

const signs = { plus: "+", minus: "\u2212", equals: "=" } as const;

export interface SumLine {
  key: string;
  /** How the line enters the sum. The first line has none. */
  sign?: keyof typeof signs;
  label: string;
  value: ReactNode;
  /** Where the figure comes from; the whole line leads there. */
  href?: string;
}

/**
 * A sum that closes, as in a statement: figures in one column, each with its sign, a rule, and the
 * total with the accountant's double line. Values arrive calculated; nothing is added up here.
 */
export function Sum({
  lines,
  total,
  size = "regular",
}: {
  lines: readonly SumLine[];
  total: { label: string; value: ReactNode };
  /** "display" is for the public pages, where the sum is the headline and has no card around it. */
  size?: "regular" | "display";
}) {
  const display = size === "display";
  const t = useTranslations("Common");
  const sign = (name?: keyof typeof signs) => (
    <span
      className={cn(
        "inline-block w-5 shrink-0 text-muted-foreground tabular-nums",
        display && "md:w-7",
      )}
    >
      {name && (
        <>
          <span aria-hidden="true">{signs[name]}</span>
          <span className="sr-only">{t(`sum_${name}`)} </span>
        </>
      )}
    </span>
  );
  return (
    <dl
      className={cn(
        "@container text-sm",
        display && "text-[clamp(0.9375rem,4.4vw,1.0625rem)] md:text-xl",
      )}
    >
      {lines.map((line) => (
        <div
          key={line.key}
          className={cn(
            "relative -mx-2 flex min-h-11 flex-wrap items-center gap-x-3 rounded-lg px-2",
            display ? "md:min-h-14" : "pointer-fine:min-h-9",
            line.href &&
              "transition-colors hover:bg-subtle has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-ring",
          )}
        >
          <dt className="flex flex-auto items-baseline leading-5">
            {sign(line.sign)}
            {line.href ? (
              <Link
                href={line.href}
                className="min-w-0 underline decoration-divider decoration-1 underline-offset-4 after:absolute after:inset-0 focus-visible:outline-none"
              >
                {line.label}
              </Link>
            ) : (
              <span className="min-w-0">{line.label}</span>
            )}
          </dt>
          <dd className="ms-auto text-end leading-5">{line.value}</dd>
        </div>
      ))}
      <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-3 border-t border-foreground pt-2.5">
        <dt className="flex items-baseline leading-6 font-semibold">
          {sign("equals")}
          {total.label}
        </dt>
        <dd
          className={cn(
            "ms-auto border-b-[3px] border-double border-foreground pb-1 text-end leading-tight font-semibold tracking-[-0.01em]",
            display
              ? "border-b-4 text-[clamp(1.375rem,9cqi,3rem)] tracking-[-0.025em]"
              : "text-[clamp(1.25rem,7.5cqi,1.75rem)]",
          )}
        >
          {total.value}
        </dd>
      </div>
    </dl>
  );
}
