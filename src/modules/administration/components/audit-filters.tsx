"use client";
import Link from "next/link";
import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronRight, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DateField } from "@/components/ui/date-field";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { actionsIn, auditActions } from "../domain/audit";
import { auditHref, type AuditFilterValues } from "./audit-href";

export function AuditFilters({
  values,
  accounts,
}: {
  values: AuditFilterValues;
  accounts: readonly { value: string; label: string }[];
}) {
  const t = useTranslations("Administration"),
    router = useRouter(),
    id = useId(),
    [pending, start] = useTransition();
  const apply = (change: Partial<AuditFilterValues>) =>
    start(() => router.push(auditHref({ ...values, ...change })));
  const actions = values.category ? actionsIn(values.category) : auditActions;
  const active = !!(
    values.category ||
    values.action ||
    values.account ||
    values.from ||
    values.to
  );
  const refined = [
    values.action,
    values.account,
    values.from,
    values.to,
  ].filter(Boolean).length;
  // On a phone four stacked fields would push the trail off the first screen. From `sm` up they
  // are always visible and this toggle does not exist.
  const [open, setOpen] = useState(refined > 0);
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={`${id}-fields`}
        onClick={() => setOpen((current) => !current)}
        className="flex min-h-11 w-full items-center gap-1.5 rounded-control px-1.5 text-sm font-medium hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:hidden"
      >
        <ChevronRight
          aria-hidden="true"
          className={cn(
            "size-4 shrink-0 transition-transform",
            open && "rotate-90",
          )}
        />
        {t("filtersToggle")}{" "}
        {refined > 0 && (
          <span className="ms-auto text-xs font-normal text-muted-foreground tabular-nums">
            {t("filtersApplied", { count: refined })}
          </span>
        )}
      </button>
      <div
        id={`${id}-fields`}
        aria-busy={pending}
        className={cn(
          "items-end gap-3 max-sm:p-1.5 max-sm:pt-2 sm:grid sm:grid-cols-2",
          open ? "grid" : "hidden",
          active
            ? "lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1.2fr)_minmax(0,0.8fr)_minmax(0,0.8fr)_auto]"
            : "lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1.2fr)_minmax(0,0.8fr)_minmax(0,0.8fr)]",
        )}
      >
        <div className="min-w-0">
          <Field id={`${id}-action`} label={t("filterAction")}>
            <Select
              value={values.action ?? ""}
              onValueChange={(action) => apply({ action })}
              options={[
                { value: "", label: t("filterAllActions") },
                ...actions.map((action) => ({
                  value: action,
                  label: t(`events.${action}`),
                })),
              ]}
            />
          </Field>
        </div>
        <div className="min-w-0">
          <Field id={`${id}-account`} label={t("filterAccount")}>
            <Select
              value={values.account ?? ""}
              onValueChange={(account) => apply({ account })}
              options={[
                { value: "", label: t("filterAllAccounts") },
                ...accounts,
              ]}
            />
          </Field>
        </div>
        <Field id={`${id}-from`} label={t("filterFrom")}>
          <DateField
            value={values.from ?? ""}
            max={values.to}
            onChange={(event) => apply({ from: event.target.value })}
          />
        </Field>
        <Field id={`${id}-to`} label={t("filterTo")}>
          <DateField
            value={values.to ?? ""}
            min={values.from}
            onChange={(event) => apply({ to: event.target.value })}
          />
        </Field>
        {active && (
          <Button asChild variant="ghost" className="justify-self-start">
            <Link href="/admin/audit">
              <X aria-hidden="true" />
              {t("clearFilters")}
            </Link>
          </Button>
        )}
      </div>
    </>
  );
}
