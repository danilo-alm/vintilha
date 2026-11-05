import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type Tone =
  | "neutral"
  | "primary"
  | "success"
  | "warning"
  | "danger"
  | "info"
  | "teal"
  | "rose"
  | "amber"
  | "sky";

export const toneClasses: Record<Tone, string> = {
  neutral: "bg-subtle text-muted-foreground",
  primary: "bg-primary-soft text-primary",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
  info: "bg-info-soft text-info",
  teal: "bg-teal-soft text-teal",
  rose: "bg-rose-soft text-rose",
  amber: "bg-amber-soft text-amber",
  sky: "bg-sky-soft text-sky",
};

/** Purposeful icon on a tinted tile. Decorative: the adjacent text carries the meaning. */
export function IconTile({
  icon: Icon,
  tone = "neutral",
  size = "md",
  className,
}: {
  icon: LucideIcon;
  tone?: Tone;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center",
        size === "sm" && "size-7 rounded-md",
        size === "md" && "size-8 rounded-lg",
        size === "lg" && "size-11 rounded-xl",
        toneClasses[tone],
        className,
      )}
    >
      <Icon className={size === "lg" ? "size-5" : "size-4"} />
    </span>
  );
}
