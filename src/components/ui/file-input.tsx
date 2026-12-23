"use client";

import { useRef, useState, type ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { FileText, Loader2, Upload, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { fieldAdornmentButton } from "./field-styles";
import { useFieldControl } from "./field";

/**
 * File area: a compact drop target with its action, then the chosen file with its removal. The
 * caller decides what a file means, including checking its type after a drop, and owns `file`.
 * The native input stays, invisible, so keyboard and screen readers get the system's file button.
 */
export function FileInput({
  id,
  accept,
  file,
  onFile,
  onRemove,
  hint,
  busy,
  busyLabel,
  disabled,
  invalid,
  className,
  "aria-describedby": describedBy,
  "aria-label": ariaLabel,
}: {
  id?: string;
  accept?: string;
  /** What is chosen now. */
  file?: { name: string; size?: number; meta?: ReactNode } | null;
  onFile: (file: File) => void;
  /** Absent means the file cannot be taken back here. */
  onRemove?: () => void;
  /** Accepted formats and limits. */
  hint?: ReactNode;
  busy?: boolean;
  /** Replaces the call to action while `busy`. */
  busyLabel?: string;
  disabled?: boolean;
  invalid?: boolean;
  className?: string;
  "aria-describedby"?: string;
  "aria-label"?: string;
}) {
  const t = useTranslations("Shared");
  const format = useFormatter();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const field = useFieldControl({
    id,
    "aria-describedby": describedBy,
    "aria-invalid": invalid || undefined,
  });
  const off = disabled || busy;
  const drop = {
    onDragOver: (event: React.DragEvent) => {
      event.preventDefault();
      if (!off) setOver(true);
    },
    onDragLeave: () => setOver(false),
    onDrop: (event: React.DragEvent) => {
      event.preventDefault();
      setOver(false);
      const dropped = event.dataTransfer.files[0];
      if (dropped && !off) onFile(dropped);
    },
  };
  const native = (
    <input
      ref={input}
      {...field}
      aria-label={ariaLabel}
      type="file"
      accept={accept}
      disabled={off}
      className="sr-only"
      onChange={(event) => {
        const chosen = event.currentTarget.files?.[0];
        // The same file can be chosen again after it is fixed on disk.
        event.currentTarget.value = "";
        if (chosen) onFile(chosen);
      }}
    />
  );
  if (file)
    return (
      <div
        {...drop}
        data-slot="file-input"
        className={cn(
          "flex min-h-11 w-full min-w-0 items-center gap-2.5 rounded-lg border border-input bg-card ps-3 text-sm transition-colors pointer-fine:min-h-9",
          over && "border-primary bg-primary-soft",
          invalid && "border-danger",
          className,
        )}
      >
        <FileText
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground"
        />
        <span className="flex min-w-0 flex-1 items-baseline gap-2 py-1.5">
          <span className="min-w-0 truncate font-medium" title={file.name}>
            {file.name}
          </span>
          {(file.meta || file.size !== undefined) && (
            <span className="truncate text-xs text-muted-foreground tabular-nums max-sm:hidden">
              {file.meta ??
                format.number(Math.ceil(file.size! / 1024), {
                  style: "unit",
                  unit: "kilobyte",
                  maximumFractionDigits: 0,
                })}
            </span>
          )}
        </span>
        <label className="flex min-h-11 shrink-0 cursor-pointer items-center rounded-control px-2 text-xs font-medium text-primary transition-colors hover:bg-subtle has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-ring has-disabled:cursor-not-allowed pointer-fine:min-h-8">
          {native}
          {t("fileReplace")}
        </label>
        {onRemove && (
          <button
            type="button"
            className={fieldAdornmentButton}
            aria-label={t("fileRemove", { name: file.name })}
            disabled={off}
            onClick={onRemove}
          >
            <X aria-hidden="true" />
          </button>
        )}
      </div>
    );
  return (
    <label
      {...drop}
      data-slot="file-input"
      className={cn(
        "flex min-h-11 w-full min-w-0 cursor-pointer items-center gap-3 rounded-lg border border-dashed border-input bg-card px-3 py-2.5 text-start transition-colors hover:border-primary hover:bg-subtle/40 has-disabled:cursor-not-allowed has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring has-disabled:hover:border-input has-disabled:hover:bg-card",
        over && "border-primary bg-primary-soft",
        invalid && "border-danger",
        className,
      )}
    >
      {native}
      <span
        aria-hidden="true"
        className="flex size-8 shrink-0 items-center justify-center rounded-md bg-subtle text-muted-foreground"
      >
        {busy ? (
          <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
        ) : (
          <Upload className="size-4" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] leading-5">
          {busy ? (
            (busyLabel ?? t("fileWorking"))
          ) : (
            <>
              <span className="font-medium text-primary">
                {t("fileChoose")}
              </span>{" "}
              <span className="text-muted-foreground max-sm:hidden pointer-coarse:hidden">
                {t("fileDrop")}
              </span>
            </>
          )}
        </span>
        {hint && (
          <span className="block text-xs leading-4 text-muted-foreground">
            {hint}
          </span>
        )}
      </span>
    </label>
  );
}
