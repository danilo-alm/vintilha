"use client";

import { inset } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { HelpPopover } from "@/components/ui/help-popover";
import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ArrowRight, Check, Eye, Wand2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useFormDialog } from "@/components/ui/form-dialog-context";
import { MultiSelect } from "@/components/ui/multi-select";
import { Notice } from "@/components/ui/notice";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ruleSchema } from "../contracts/validation";
import type { Label, Rule, RuleDetails } from "../domain/ledger";
import { defaultLabelIcon } from "../domain/label-icon";
import { LabelIcon } from "./label-icon";
import { MutationError, useMutation } from "./mutation";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { focusFirstInvalid } from "@/lib/focus-first-invalid";

export type RuleAccount = { id: string; nickname: string };

const emptyRule: RuleDetails = {
  name: "",
  matchField: "any",
  matchType: "contains",
  matchValue: "",
  accountId: null,
  setCategoryId: null,
  addTagIds: [],
  renameTo: null,
  active: true,
  priority: 100,
};

/** The whole card opens the rule; the preview is its one contextual next step. */
export function RuleCard({
  rule,
  labels,
  accounts,
  onEdit,
  onImpact,
}: {
  rule: Rule;
  labels: Label[];
  accounts: RuleAccount[];
  onEdit: () => void;
  onImpact: () => void;
}) {
  const t = useTranslations("LedgerFlow");
  const x = useTranslations("LedgerExtras");
  const category = labels.find((label) => label.id === rule.setCategoryId);
  const account = accounts.find((item) => item.id === rule.accountId);
  return (
    <li className="group relative flex h-full min-w-0 flex-col gap-2 rounded-xl border border-outline bg-card p-3 transition-colors hover:bg-subtle/60">
      <div className="flex min-w-0 items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
          <Wand2 aria-hidden="true" className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-x-1.5">
            <button
              type="button"
              aria-label={x("ruleEditNamed", { name: rule.name })}
              className="min-w-0 text-start text-sm leading-5 font-medium [overflow-wrap:anywhere] after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-primary"
              onClick={onEdit}
            >
              {rule.name}
            </button>
            {!rule.active && <Badge>{x("ruleInactive")}</Badge>}
          </div>
          <p className="mt-0.5 text-xs leading-4 [overflow-wrap:anywhere] text-muted-foreground">
            {x("ruleWhen", {
              field: x(`matchWhen_${rule.matchField}`),
              type: x(`matchVerb_${rule.matchType}`),
              value: rule.matchValue,
            })}
            {account ? ` · ${account.nickname}` : ""}
          </p>
        </div>
      </div>
      <div className="mt-auto flex min-w-0 flex-wrap items-end justify-between gap-x-3 gap-y-1">
        <ul className="min-w-0 flex-1 basis-40 space-y-0.5 text-xs leading-4">
          {rule.renameTo && (
            <li className="[overflow-wrap:anywhere]">
              <span className="text-muted-foreground">
                {x("ruleRenames")}:{" "}
              </span>
              {rule.renameTo}
            </li>
          )}
          {category && (
            <li className="[overflow-wrap:anywhere]">
              <span className="text-muted-foreground">{t("categoryId")}: </span>
              {category.name}
            </li>
          )}
          {rule.addTagIds.length > 0 && (
            <li className="[overflow-wrap:anywhere]">
              <span className="text-muted-foreground">{t("tags")}: </span>
              {rule.addTagIds
                .map((id) => labels.find((label) => label.id === id)?.name)
                .filter(Boolean)
                .join(", ")}
            </li>
          )}
        </ul>
        <Button
          variant="ghost"
          size="sm"
          className="relative z-10"
          aria-label={x("rulePreviewNamed", { name: rule.name })}
          onClick={onImpact}
        >
          <Eye aria-hidden="true" />
          {x("rulePreview")}
        </Button>
      </div>
    </li>
  );
}

export function RuleEditor({
  rule,
  labels,
  accounts,
  onSaved,
  onRemoved,
}: {
  rule?: Rule;
  labels: Label[];
  accounts: RuleAccount[];
  onSaved: () => void;
  onRemoved: () => void;
}) {
  const t = useTranslations("LedgerFlow");
  const x = useTranslations("LedgerExtras");
  const dialog = useFormDialog();
  const mutation = useMutation();
  const removal = useMutation();
  const [details, setDetails] = useState<RuleDetails>(() => {
    if (!rule) return emptyRule;
    const { name, matchField, matchType, matchValue, accountId } = rule;
    return {
      name,
      matchField,
      matchType,
      matchValue,
      accountId,
      setCategoryId: rule.setCategoryId,
      addTagIds: rule.addTagIds,
      renameTo: rule.renameTo,
      active: rule.active,
      priority: rule.priority,
    };
  });
  const [issues, setIssues] = useState<Set<string>>(new Set());
  const change = <K extends keyof RuleDetails>(
    key: K,
    value: RuleDetails[K],
  ) => {
    setDetails((current) => ({ ...current, [key]: value }));
    setIssues(new Set());
  };
  const fieldError = (name: string) =>
    issues.has(name) && (
      <p role="alert" className="mt-1.5 text-[13px] text-danger">
        {t("fieldError")}
      </p>
    );
  const labelOption = (label: Label) => ({
    value: label.id,
    label: label.name,
    icon: <LabelIcon icon={label.icon ?? defaultLabelIcon(label.type)} />,
  });
  const tags = labels.filter((label) => label.type === "tag");
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={async (event) => {
        event.preventDefault();
        const input = {
          ...details,
          name: details.name.trim(),
          matchValue: details.matchValue.trim(),
          renameTo: details.renameTo?.trim() || null,
          priority: Number.isInteger(details.priority) ? details.priority : -1,
        };
        const parsed = ruleSchema.safeParse(input);
        if (!parsed.success) {
          // The check that a rule does something has no field of its own.
          setIssues(
            new Set(
              parsed.error.issues.map((issue) =>
                String(issue.path[0] ?? "effect"),
              ),
            ),
          );
          focusFirstInvalid(event.currentTarget);
          return;
        }
        setIssues(new Set());
        const result = await mutation.send(
          `/api/ledger/rules${rule ? `/${rule.id}` : ""}`,
          rule ? "PATCH" : "POST",
          rule ? { version: rule.version, details: parsed.data } : parsed.data,
        );
        if (result) onSaved();
      }}
    >
      <p className="text-xs leading-4 text-muted-foreground">
        {x("rulesIntro")}
      </p>
      <fieldset disabled={mutation.pending} className="min-w-0 space-y-4">
        <legend className="sr-only">{x("rulesTab")}</legend>
        <div>
          <Field id="rule-name" label={x("ruleName")}>
            <Input
              maxLength={80}
              autoComplete="off"
              placeholder={x("ruleNamePlaceholder")}
              aria-invalid={issues.has("name")}
              value={details.name}
              onChange={(event) => change("name", event.currentTarget.value)}
            />
          </Field>
          {fieldError("name")}
        </div>
        <section
          aria-labelledby="rule-when"
          className="space-y-3 rounded-xl bg-subtle/60 p-3"
        >
          <h3 id="rule-when" className="text-[13px] leading-5 font-semibold">
            {x("ruleWhenTitle")}
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field id="rule-field" label={x("ruleField")}>
              <Select
                value={details.matchField}
                onValueChange={(value) =>
                  change("matchField", value as RuleDetails["matchField"])
                }
                options={(["any", "description", "payee"] as const).map(
                  (value) => ({
                    value,
                    label: x(`matchField_${value}`),
                  }),
                )}
              />
            </Field>
            <Field id="rule-type" label={x("ruleType")}>
              <Select
                value={details.matchType}
                onValueChange={(value) =>
                  change("matchType", value as RuleDetails["matchType"])
                }
                options={(["contains", "startsWith", "equals"] as const).map(
                  (value) => ({
                    value,
                    label: x(`matchType_${value}`),
                  }),
                )}
              />
            </Field>
            <div className="min-w-0">
              <Field id="rule-value" label={x("ruleValue")}>
                <Input
                  maxLength={120}
                  autoComplete="off"
                  placeholder={x("ruleValuePlaceholder")}
                  aria-invalid={issues.has("matchValue")}
                  value={details.matchValue}
                  onChange={(event) =>
                    change("matchValue", event.currentTarget.value)
                  }
                />
              </Field>
              {fieldError("matchValue")}
            </div>
            <Field id="rule-account" label={x("ruleAccount")}>
              <Select
                value={details.accountId ?? ""}
                onValueChange={(value) => change("accountId", value || null)}
                options={[
                  { value: "", label: x("allAccounts") },
                  ...accounts.map((account) => ({
                    value: account.id,
                    label: account.nickname,
                  })),
                ]}
              />
            </Field>
          </div>
        </section>
        <section
          aria-labelledby="rule-then"
          className="space-y-3 rounded-xl bg-subtle/60 p-3"
        >
          <h3 id="rule-then" className="text-[13px] leading-5 font-semibold">
            {x("ruleThenTitle")}
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              id="rule-rename"
              label={x("ruleRename")}
              help={
                <HelpPopover label={x("ruleRename")}>
                  {x("ruleRenameNote")}
                </HelpPopover>
              }
              className="min-w-0 sm:col-span-2"
            >
              <Input
                maxLength={120}
                autoComplete="off"
                placeholder={x("ruleRenamePlaceholder")}
                value={details.renameTo ?? ""}
                onChange={(event) =>
                  change("renameTo", event.currentTarget.value)
                }
              />
            </Field>
            <Field id="rule-category" label={t("categoryId")}>
              <Select
                value={details.setCategoryId ?? ""}
                onValueChange={(value) =>
                  change("setCategoryId", value || null)
                }
                options={[
                  { value: "", label: x("ruleNoCategory") },
                  ...labels
                    .filter((label) => label.type === "category")
                    .map(labelOption),
                ]}
              />
            </Field>
            {tags.length > 0 && (
              <Field id="rule-tags" label={t("tags")}>
                <MultiSelect
                  label={t("tags")}
                  options={tags.map(labelOption)}
                  value={details.addTagIds}
                  onChange={(value) => change("addTagIds", value)}
                  placeholder={x("ruleNoTags")}
                  unit={x("batchTagsUnit")}
                  align="end"
                />
              </Field>
            )}
          </div>
          {issues.has("effect") && (
            <p role="alert" className="text-[13px] text-danger">
              {x("ruleEffectError")}
            </p>
          )}
        </section>
        <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
          <Field
            id="rule-priority"
            label={x("rulePriority")}
            help={
              <HelpPopover label={x("rulePriority")}>
                {x("rulePriorityNote")}
              </HelpPopover>
            }
            className="w-32"
          >
            <Input
              type="number"
              min={0}
              max={1000}
              step={1}
              aria-invalid={issues.has("priority")}
              value={Number.isNaN(details.priority) ? "" : details.priority}
              onChange={(event) =>
                change("priority", event.currentTarget.valueAsNumber)
              }
            />
          </Field>

          <Checkbox
            className="w-full"
            checked={details.active}
            onChange={(event) => change("active", event.currentTarget.checked)}
            label={x("ruleActive")}
          />
        </div>
      </fieldset>
      <MutationError
        error={mutation.error}
        reviewHref="/app/organization?tab=rules"
      />
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-divider pt-3.5">
        <div>
          {rule && (
            <ConfirmDialog
              title={x("ruleDeleteTitle", { name: rule.name })}
              description={x("ruleDeleteNote")}
              confirmLabel={x("ruleDeleteConfirm")}
              variant="danger"
              triggerLabel={x("ruleDelete")}
              triggerVariant="ghost"
              error={<MutationError error={removal.error} />}
              onConfirm={async () =>
                (await removal.send(
                  `/api/ledger/rules/${rule.id}`,
                  "DELETE",
                  {},
                )) ?? false
              }
              onComplete={onRemoved}
            />
          )}
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            variant="outline"
            disabled={mutation.pending}
            onClick={dialog?.close}
          >
            {x("cancel")}
          </Button>
          <Button
            type="submit"
            disabled={mutation.pending}
            aria-busy={mutation.pending}
          >
            <Check aria-hidden="true" />
            {x("ruleSave")}
          </Button>
        </div>
      </div>
    </form>
  );
}

interface ImpactItem {
  id: string;
  date: string;
  description: string;
  before: { categoryId: string | null; payee: string };
  after: { categoryId: string | null; payee: string };
}

/** What applying a rule to the history would change, read before anything is written. */
export function RuleImpact({
  rule,
  labels,
  onApplied,
}: {
  rule: Rule;
  labels: Label[];
  onApplied: (affected: number) => void;
}) {
  const t = useTranslations("LedgerFlow");
  const x = useTranslations("LedgerExtras");
  const locale = useLocale();
  const dialog = useFormDialog();
  const mutation = useMutation();
  const [items, setItems] = useState<ImpactItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    fetch(`/api/ledger/rules/${rule.id}/apply`)
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status));
        return response.json() as Promise<{ items: ImpactItem[] }>;
      })
      .then((result) => {
        if (active) setItems(result.items);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [rule.id]);
  const nameOf = (id: string | null) =>
    labels.find((label) => label.id === id)?.name ?? t("uncategorized");
  const day = (value: string) =>
    new Intl.DateTimeFormat(locale, {
      timeZone: "UTC",
      dateStyle: "medium",
    }).format(new Date(`${value}T00:00:00Z`));
  return (
    <div className="space-y-3.5">
      <p className="text-xs leading-4 text-muted-foreground">
        {x("rulesIntro")}
      </p>
      {failed ? (
        <Notice tone="danger" role="alert">
          {t("unavailable")}
        </Notice>
      ) : !items ? (
        <div className="space-y-2" role="status" aria-label={x("ruleLoading")}>
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : items.length === 0 ? (
        <Notice>{x("ruleNoImpact")}</Notice>
      ) : (
        <>
          <p className="text-[13px] leading-5 font-medium">
            {x("ruleImpactCount", { count: items.length })}
          </p>
          <ul className={cn(inset, "rows [--row-inset:0.75rem]")}>
            {items.map((item) => {
              const rows = [
                ...(item.before.payee !== item.after.payee
                  ? [
                      {
                        label: t("payee"),
                        from: item.before.payee || t("none"),
                        to: item.after.payee,
                      },
                    ]
                  : []),
                ...(item.before.categoryId !== item.after.categoryId
                  ? [
                      {
                        label: t("categoryId"),
                        from: nameOf(item.before.categoryId),
                        to: nameOf(item.after.categoryId),
                      },
                    ]
                  : []),
              ];
              return (
                <li key={item.id} className="min-w-0 px-3 py-2">
                  <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3">
                    <p className="min-w-0 text-[13px] leading-5 font-medium [overflow-wrap:anywhere]">
                      {item.description}
                    </p>
                    <p className="text-xs leading-5 text-muted-foreground">
                      {day(item.date)}
                    </p>
                  </div>
                  {rows.length === 0 ? (
                    <p className="text-xs leading-4 text-muted-foreground">
                      {x("ruleTagsOnly")}
                    </p>
                  ) : (
                    <ul className="mt-0.5 space-y-0.5">
                      {rows.map((row) => (
                        <li
                          key={row.label}
                          className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-xs leading-4"
                        >
                          <span className="text-muted-foreground">
                            {row.label}:
                          </span>
                          <span className="sr-only">{x("batchBefore")}</span>
                          <span className="text-muted-foreground [overflow-wrap:anywhere]">
                            {row.from}
                          </span>
                          <ArrowRight
                            aria-hidden="true"
                            className="size-3 shrink-0 text-muted-foreground"
                          />
                          <span className="sr-only">{x("batchAfter")}</span>
                          <span className="font-medium [overflow-wrap:anywhere]">
                            {row.to}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
      <MutationError
        error={mutation.error}
        reviewHref="/app/organization?tab=rules"
      />
      <div className="flex flex-wrap justify-end gap-2 border-t border-divider pt-3.5">
        <Button
          variant="outline"
          disabled={mutation.pending}
          onClick={dialog?.close}
        >
          {x("close")}
        </Button>
        {!!items?.length && (
          <Button
            disabled={mutation.pending}
            aria-busy={mutation.pending}
            onClick={async () => {
              const result = await mutation.send(
                `/api/ledger/rules/${rule.id}/apply`,
                "POST",
                {},
              );
              if (result) onApplied(result.affected);
            }}
          >
            {x("ruleApply", { count: items.length })}
          </Button>
        )}
      </div>
    </div>
  );
}
