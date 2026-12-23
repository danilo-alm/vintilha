import type { IconComponent } from "@/components/icons";
import { cn } from "@/lib/utils";

/** Color is meaning: a state or the brand. Which area something belongs to is not a tone. */
export type Tone =
  "neutral" | "primary" | "success" | "warning" | "danger" | "info";

export const toneClasses: Record<Tone, string> = {
  neutral: "bg-subtle text-muted-foreground",
  primary: "bg-primary-soft text-primary",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
  info: "bg-info-soft text-info",
};

/** Icon of a list item, on a quiet tile. Decorative: the adjacent text carries the meaning. */
export function IconTile({
  icon: Icon,
  tone = "neutral",
  size = "md",
  className,
}: {
  icon: IconComponent;
  tone?: Tone;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-lg",
        size === "sm" && "size-7",
        size === "md" && "size-8",
        size === "lg" && "size-11",
        toneClasses[tone],
        tone === "neutral" && "text-foreground",
        className,
      )}
    >
      <Icon className={size === "lg" ? "size-6" : "size-[18px]"} />
    </span>
  );
}
