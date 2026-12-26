"use client";

import { inset } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ArrowRight, Eye, Wand2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { RecordForm } from "@/components/forms/record-form";
import { useFormDialog } from "@/components/ui/form-dialog-context";
import { Notice } from "@/components/ui/notice";
import { Skeleton } from "@/components/ui/skeleton";
import type { Label, Rule } from "../domain/ledger";
import { defaultLabelIcon } from "../domain/label-icon";
import {
  ruleAnswers,
  ruleDetailsOf,
  ruleEffects,
  ruleProblems,
} from "../read-models/rule-answers";
import { LabelIcon } from "./label-icon";
import { MutationError, useMutation } from "./mutation";

export type RuleAccount = { id: string; nickname: string };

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

/** A rule asked as a sentence: what to look for, and what to do when it is found. */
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
  const removal = useMutation();
  const nameOf = (id: string) => labels.find((label) => label.id === id)?.name;
  const tags = labels.filter((label) => label.type === "tag");
  return (
    <RecordForm<Rule>
      record={rule}
      name="rule"
      url="/api/ledger/rules"
      recordKey="rule"
      change={{ action: undefined }}
      answers={ruleAnswers}
      data={(values) => {
        const details = ruleDetailsOf(values);
        return [
          {
            id: "matchValue",
            question: x("ruleTextQuestion"),
            help: x("rulesIntro"),
            label: x("ruleTextLine"),
            fields: [
              {
                name: "matchValue",
                label: x("ruleValue"),
                type: "text",
                max: 120,
                note: x("ruleValuePlaceholder"),
              },
            ],
          },
          {
            id: "setCategoryId",
            question: x("ruleCategoryQuestion"),
            fields: [
              {
                name: "setCategoryId",
                label: t("categoryId"),
                type: "select",
                options: [
                  { value: "", label: x("ruleNoCategory") },
                  ...labels
                    .filter((label) => label.type === "category")
                    .map((label) => ({
                      value: label.id,
                      label: label.name,
                      icon: (
                        <LabelIcon
                          icon={label.icon ?? defaultLabelIcon(label.type)}
                        />
                      ),
                    })),
                ],
              },
            ],
            show: details.setCategoryId
              ? nameOf(details.setCategoryId)
              : x("ruleNoCategory"),
          },
          {
            id: "renameTo",
            // Without a category the rule still has to do something.
            question: values.setCategoryId
              ? undefined
              : x("ruleRenameQuestion"),
            help: x("ruleRenameNote"),
            label: x("ruleRenames"),
            fields: [
              {
                name: "renameTo",
                label: x("ruleRename"),
                type: "text",
                max: 120,
                optional: true,
                hint: x("ruleRenameNote"),
              },
            ],
          },
          {
            id: "addTagIds",
            fields: [
              {
                name: "addTagIds",
                label: t("tags"),
                type: "multi",
                options: tags.map((tag) => ({
                  value: tag.id,
                  label: tag.name,
                })),
                when: () => tags.length > 0,
              },
            ],
          },
          {
            id: "matchField",
            fields: [
              {
                name: "matchField",
                label: x("ruleField"),
                type: "select",
                options: (["any", "description", "payee"] as const).map(
                  (value) => ({ value, label: x(`matchField_${value}`) }),
                ),
              },
            ],
          },
          {
            id: "matchType",
            fields: [
              {
                name: "matchType",
                label: x("ruleType"),
                type: "select",
                options: (["contains", "startsWith", "equals"] as const).map(
                  (value) => ({ value, label: x(`matchType_${value}`) }),
                ),
              },
            ],
          },
          {
            id: "accountId",
            show:
              accounts.find(({ id }) => id === details.accountId)?.nickname ??
              x("allAccounts"),
            fields: [
              {
                name: "accountId",
                label: x("ruleAccount"),
                type: "select",
                options: [
                  { value: "", label: x("allAccounts") },
                  ...accounts.map((account) => ({
                    value: account.id,
                    label: account.nickname,
                  })),
                ],
              },
            ],
          },
          {
            id: "name",
            show: details.name || null,
            start: { name: details.name },
            fields: [
              { name: "name", label: x("ruleName"), type: "text", max: 80 },
            ],
          },
          {
            id: "priority",
            fields: [
              {
                name: "priority",
                label: x("rulePriority"),
                type: "integer",
                min: 0,
                max: 1000,
                hint: x("rulePriorityNote"),
              },
            ],
          },
          {
            id: "active",
            label: x("ruleActiveLine"),
            fields: [
              { name: "active", label: x("ruleActive"), type: "checkbox" },
            ],
          },
        ];
      }}
      details={ruleDetailsOf}
      problems={ruleProblems}
      message={(field) =>
        field === "" || (ruleEffects as readonly string[]).includes(field)
          ? x("ruleEffectError")
          : undefined
      }
      summary={(values) => {
        const { matchField, matchType, matchValue, ...effect } =
          ruleDetailsOf(values);
        const category = effect.setCategoryId && nameOf(effect.setCategoryId);
        return (
          <div className="mb-3 rounded-xl bg-subtle/60 p-3 text-sm leading-6 [overflow-wrap:anywhere]">
            <p>
              {x("ruleWhen", {
                field: x(`matchWhen_${matchField}`),
                type: x(`matchVerb_${matchType}`),
                value: matchValue,
              })}
            </p>
            {category && (
              <p className="font-medium">
                {x("ruleThenCategory", { category })}
              </p>
            )}
            {effect.renameTo && (
              <p className="font-medium">
                {x("ruleThenRename", { name: effect.renameTo })}
              </p>
            )}
            {effect.addTagIds.length > 0 && (
              <p className="font-medium">
                {x("ruleThenTags", {
                  tags: effect.addTagIds.map(nameOf).join(", "),
                })}
              </p>
            )}
          </div>
        );
      }}
      submitLabel={x("ruleSave")}
      savedLabel={x("ruleSaved")}
      reviewHref="/app/organization?tab=rules"
      onSaved={onSaved}
      footer={
        rule && (
          <div className="mt-2 flex justify-end">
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
          </div>
        )
      }
    />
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
      <div className="action-row flex flex-wrap justify-end gap-2 border-t border-divider pt-3.5">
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
