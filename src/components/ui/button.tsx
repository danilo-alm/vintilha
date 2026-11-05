// Adapted from shadcn/ui (MIT). See THIRD_PARTY_NOTICES.md.
import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium whitespace-nowrap transition-[color,background-color,border-color,scale] active:scale-[0.98] pointer-fine:min-h-9 disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100 aria-disabled:active:scale-100 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground hover:bg-action-hover active:bg-action-pressed",
        outline: "border border-input bg-card text-foreground hover:bg-subtle",
        danger: "bg-danger text-card hover:bg-danger/90 active:bg-danger/80",
        soft: "bg-primary-soft text-primary hover:bg-primary-soft/70",
        ghost: "text-muted-foreground hover:bg-subtle hover:text-foreground",
      },
      size: {
        default: "",
        sm: "px-2.5 text-[13px] pointer-fine:min-h-8",
        icon: "size-11 p-0 pointer-fine:size-9",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

function Button({
  className,
  variant,
  size,
  asChild = false,
  type = "button",
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      data-slot="button"
      data-variant={variant ?? "default"}
      type={asChild ? undefined : type}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
