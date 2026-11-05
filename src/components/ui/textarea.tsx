"use client";

import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { useFieldControl } from "./field";
import { fieldControl } from "./field-styles";

type TextareaProps = Omit<ComponentProps<"textarea">, "maxLength"> & {
  maxLength: number;
};

/** Multiline field with an explicit character budget for every use. Size comes from the layout. */
export function Textarea({
  maxLength,
  id,
  className,
  ...props
}: TextareaProps) {
  const field = useFieldControl({
    id,
    "aria-describedby": props["aria-describedby"],
    "aria-invalid": props["aria-invalid"],
  });
  return (
    <textarea
      {...props}
      {...field}
      maxLength={maxLength}
      className={cn(
        fieldControl,
        "block min-h-16 px-3 py-2 placeholder:text-muted-foreground read-only:bg-subtle read-only:text-muted-foreground read-only:hover:border-input pointer-fine:min-h-16",
        className,
      )}
    />
  );
}
