// Adapted from shadcn/ui (MIT). See THIRD_PARTY_NOTICES.md.
import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-control px-[18px] py-1.5 text-[15px] font-semibold whitespace-nowrap transition-[color,background-color,border-color,scale] duration-(--motion-press) active:scale-[0.97] pointer-fine:min-h-10.5 disabled:cursor-not-allowed disabled:opacity-60 [&_svg]:pointer-events-none [&_svg]:size-[18px] [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          // Out of reach is grey and readable; only one that is working keeps its colour.
          "bg-primary text-primary-foreground hover:bg-action-hover active:bg-action-pressed [&:disabled:not([aria-busy=true])]:bg-subtle [&:disabled:not([aria-busy=true])]:text-muted-foreground [&:disabled:not([aria-busy=true])]:opacity-100",
        outline: "border border-input bg-card text-foreground hover:bg-subtle",
        danger: "bg-danger text-card hover:bg-danger/90 active:bg-danger/80",
        soft: "bg-subtle text-foreground hover:bg-subtle/70",
        /** A secondary action in words, without a box. */
        text: "bg-transparent px-1 text-primary hover:underline",
        "danger-soft": "bg-danger-soft text-danger hover:bg-danger-soft/70",
        ghost: "text-muted-foreground hover:bg-subtle hover:text-foreground",
      },
      size: {
        default: "",
        // A slim pill whose touch area still has 44 px.
        sm: "relative min-h-8 px-3 py-1 text-sm after:absolute after:inset-x-0 after:-inset-y-1.5 pointer-fine:min-h-9 pointer-fine:px-3.5 [&_svg]:size-4",
        icon: "size-11 min-h-11 p-0 pointer-fine:size-10 pointer-fine:min-h-10",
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
