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
  roomy = false,
  shortLabel,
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
  /** A tall drop area where there is a pointer to drop with; a phone keeps the compact row. */
  roomy?: boolean;
  /** Replaces the call to action on a phone, where nothing is dropped. */
  shortLabel?: string;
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
        roomy && "p-3.5 sm:flex-col sm:gap-3.5 sm:py-5.5 sm:text-center",
        className,
      )}
    >
      {native}
      <span
        aria-hidden="true"
        className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary"
      >
        {busy ? (
          <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
        ) : (
          <Upload className="size-4.5" />
        )}
      </span>
      <span className={cn("min-w-0", roomy ? "max-sm:flex-1" : "flex-1")}>
        <span className="block text-[15px] leading-5">
          {busy ? (
            (busyLabel ?? t("fileWorking"))
          ) : (
            <>
              {shortLabel && (
                <span className="font-semibold text-primary sm:hidden">
                  {shortLabel}
                </span>
              )}
              <span
                className={cn(
                  "font-semibold text-primary",
                  shortLabel && "max-sm:hidden",
                )}
              >
                {t("fileChoose")}
              </span>{" "}
              <span className="max-sm:hidden pointer-coarse:hidden">
                {t("fileDrop")}
              </span>
            </>
          )}
        </span>
        {hint && (
          <span className="mt-0.5 block text-[13px] leading-[1.125rem] text-muted-foreground">
            {hint}
          </span>
        )}
      </span>
    </label>
  );
}
