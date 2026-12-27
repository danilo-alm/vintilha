import Link from "next/link";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import type { Label } from "../domain/ledger";
import { labelHref } from "../presentation/filters-query";
import { defaultLabelIcon, type LabelIconKey } from "../domain/label-icon";
import { labelIcons } from "./label-icons";

export function LabelIcon({
  icon,
  className,
}: {
  icon: LabelIconKey | "uncategorized";
  className?: string;
}) {
  const Icon = labelIcons[icon];
  return (
    <Icon aria-hidden="true" className={cn("size-4 shrink-0", className)} />
  );
}

export function LabelDisplay({
  label,
  className,
}: {
  label: Pick<Label, "name" | "type"> & Partial<Pick<Label, "icon">>;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5", className)}>
      <LabelIcon icon={label.icon ?? defaultLabelIcon(label.type)} />
      <span className="break-words">{label.name}</span>
    </span>
  );
}

/** A category or tag that leads to its records; without one, to those that still need a category. */
export function LabelLink({
  label,
  className,
}: {
  label?: Pick<Label, "id" | "name" | "type"> & Partial<Pick<Label, "icon">>;
  className?: string;
}) {
  const t = useTranslations("LedgerFlow");
  return (
    <Link
      href={labelHref(label)}
      className={cn(
        "inline-flex min-h-11 max-w-full min-w-0 items-center hover:underline pointer-fine:min-h-0",
        label ? "text-primary" : "text-warning",
        className,
      )}
    >
      {label ? <LabelDisplay label={label} /> : t("uncategorized")}
    </Link>
  );
}
