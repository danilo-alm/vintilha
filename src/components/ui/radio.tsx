import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { choiceIndicator } from "./field-styles";

type RadioProps = Omit<ComponentProps<"input">, "type"> & {
  label?: ReactNode;
  description?: ReactNode;
  className?: string;
};

function RadioDot({
  className,
  ...props
}: Omit<ComponentProps<"input">, "type">) {
  return (
    <span className="relative inline-flex size-4 shrink-0">
      <input
        {...props}
        type="radio"
        className={cn(choiceIndicator, "size-4 rounded-full", className)}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 m-auto size-1.5 scale-0 rounded-full bg-primary-foreground transition-transform duration-(--motion-feedback) ease-enter peer-checked:scale-100 forced-colors:bg-[CanvasText]"
      />
    </span>
  );
}

/** Native radio with the visual of the other choices. Use SegmentedControl for few short options. */
export function Radio({ label, description, className, ...props }: RadioProps) {
  if (label === undefined) return <RadioDot {...props} />;
  return (
    <label
      className={cn(
        "flex min-h-11 cursor-pointer gap-2.5 text-[13px] leading-5 has-disabled:cursor-not-allowed has-disabled:text-muted-foreground pointer-fine:min-h-8",
        description ? "items-start py-1.5" : "items-center",
        className,
      )}
    >
      <span className={cn("flex", description && "mt-0.5")}>
        <RadioDot {...props} />
      </span>
      {description ? (
        <span className="min-w-0">
          <span className="block font-medium">{label}</span>
          <span className="block text-xs leading-4 text-muted-foreground">
            {description}
          </span>
        </span>
      ) : (
        <span className="min-w-0 break-words">{label}</span>
      )}
    </label>
  );
}

/** A radio with room for a title and a line of explanation, for choices that need one. */
export function RadioCard({
  title,
  description,
  icon,
  className,
  ...props
}: Omit<ComponentProps<"input">, "type" | "title"> & {
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <label
      className={cn(
        "flex min-h-11 cursor-pointer items-start gap-2.5 rounded-lg border border-input bg-card p-2.5 transition-colors hover:border-primary has-checked:border-primary has-checked:bg-primary-soft has-disabled:cursor-not-allowed has-disabled:opacity-50 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring",
        className,
      )}
    >
      <span className="mt-0.5 flex">
        <RadioDot {...props} className="focus-visible:outline-none" />
      </span>
      {icon}
      <span className="min-w-0">
        <span className="block text-[13px] leading-5 font-medium">{title}</span>
        {description && (
          <span className="block text-xs leading-4 text-muted-foreground">
            {description}
          </span>
        )}
      </span>
    </label>
  );
}
