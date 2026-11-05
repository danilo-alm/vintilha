"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import {
  ArrowUpRight,
  Check,
  PencilLine,
  Plus,
  Search,
  Tags,
  Wand2,
} from "lucide-react";
import { useHydrated } from "@/lib/use-hydrated";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import type { Label, Rule } from "../domain/ledger";
import { defaultLabelIcon, type LabelType } from "../domain/label-icon";
import { LabelIcon } from "./label-icon";
import { LabelEditor } from "./label-editor";
import { Modal } from "./modal";
import { RuleCard, RuleEditor, RuleImpact, type RuleAccount } from "./rules";
import { SearchInput } from "@/components/ui/search-input";

const tabs = ["category", "tag", "rules"] as const;
type Tab = (typeof tabs)[number];

export function Organization({
  labels,
  rules,
  accounts,
  usage,
  initialTab,
}: {
  labels: Label[];
  rules: Rule[];
  accounts: RuleAccount[];
  /** Records using each category or tag. */
  usage: Record<string, number>;
  initialTab?: Tab;
}) {
  const t = useTranslations("LedgerFlow");
  const x = useTranslations("LedgerExtras");
  const locale = useLocale();
  const router = useRouter();
  const ready = useHydrated();
  const [tab, setTab] = useState<Tab>(initialTab ?? "category");
  const type: LabelType = tab === "tag" ? "tag" : "category";
  const [query, setQuery] = useState("");
  const [editor, setEditor] = useState<{
    type: LabelType;
    label?: Label;
  } | null>(null);
  const [ruleEditor, setRuleEditor] = useState<{ rule?: Rule } | null>(null);
  const [impact, setImpact] = useState<Rule | null>(null);
  const [saved, setSaved] = useState("");
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const byId = new Map(labels.map((label) => [label.id, label]));
  const normalize = (text: string) =>
    text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase(locale);
  const group = labels.filter((label) => label.type === type);
  const filtered = group
    .filter((label) =>
      normalize(
        `${label.name} ${byId.get(label.parentId ?? "")?.name ?? ""}`,
      ).includes(normalize(query.trim())),
    )
    .sort((a, b) => a.name.localeCompare(b.name, locale));
  const visibleRules = rules.filter((rule) =>
    normalize(
      `${rule.name} ${rule.matchValue} ${rule.renameTo ?? ""}`,
    ).includes(normalize(query.trim())),
  );
  const createLabel = () => {
    setSaved("");
    setEditor({ type });
  };
  const createRule = () => {
    setSaved("");
    setRuleEditor({});
  };
  const count = (item: Tab) =>
    item === "rules"
      ? rules.length
      : labels.filter((label) => label.type === item).length;
  const select = (item: Tab) => {
    setTab(item);
    setQuery("");
  };

  return (
    <>
      <PageHeader
        title={x("organizationTitle")}
        description={x("organizationIntro")}
        actions={
          tab === "rules" ? (
            <Button onClick={createRule} disabled={!ready}>
              <Plus aria-hidden="true" />
              {x("ruleNew")}
            </Button>
          ) : (
            <Button onClick={createLabel} disabled={!ready}>
              <Plus aria-hidden="true" />
              {t(type === "tag" ? "newTag" : "newCategory")}
            </Button>
          )
        }
      />
      <div
        role="status"
        className={
          saved
            ? "mb-4 flex items-center gap-2 text-[13px] text-success"
            : "sr-only"
        }
      >
        {saved && (
          <>
            <Check aria-hidden="true" className="size-4" />
            {saved}
          </>
        )}
      </div>
      <section
        className="min-w-0 rounded-2xl border border-divider bg-card"
        aria-label={t("savedLabels")}
      >
        <div className="flex flex-col gap-4 border-b border-divider p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div
            role="tablist"
            aria-label={t("organization")}
            className="flex gap-1 rounded-xl bg-subtle p-1"
          >
            {tabs.map((item, index) => (
              <button
                key={item}
                ref={(element) => {
                  tabRefs.current[index] = element;
                }}
                type="button"
                role="tab"
                id={`organization-tab-${item}`}
                aria-controls="organization-labels"
                aria-selected={tab === item}
                tabIndex={tab === item ? 0 : -1}
                className="flex min-h-11 flex-1 items-center justify-center gap-1 rounded-lg px-1 min-[22.5rem]:gap-1.5 min-[22.5rem]:px-2 sm:gap-2 sm:px-3 text-[13px] font-medium text-muted-foreground transition-colors aria-selected:bg-card aria-selected:text-foreground aria-selected:shadow-sm sm:flex-none pointer-fine:min-h-9"
                onClick={() => select(item)}
                onKeyDown={(event) => {
                  let next: number;
                  if (event.key === "ArrowRight")
                    next = (index + 1) % tabs.length;
                  else if (event.key === "ArrowLeft")
                    next = (index - 1 + tabs.length) % tabs.length;
                  else if (event.key === "Home") next = 0;
                  else if (event.key === "End") next = tabs.length - 1;
                  else return;
                  event.preventDefault();
                  select(tabs[next]!);
                  tabRefs.current[next]?.focus();
                }}
              >
                {item === "rules"
                  ? x("rulesTab")
                  : t(item === "tag" ? "tagsGroup" : "categoriesGroup")}
                <span className="rounded-md bg-background px-1.5 py-0.5 text-xs tabular-nums">
                  {count(item)}
                </span>
              </button>
            ))}
          </div>
          <SearchInput
            className="w-full sm:max-w-72"
            maxLength={160}
            aria-label={t(tab === "rules" ? "search" : "searchLabels")}
            placeholder={tab === "rules" ? x("ruleSearch") : t("searchLabels")}
            clearLabel={t("clearLabelSearch")}
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
          />
        </div>
        <div
          id="organization-labels"
          role="tabpanel"
          aria-labelledby={`organization-tab-${tab}`}
          tabIndex={0}
          className="p-4 sm:p-5"
        >
          {tab === "rules" ? (
            <>
              <p className="mb-4 text-[13px] leading-5 text-muted-foreground">
                {x("rulesIntro")}
              </p>
              {!visibleRules.length ? (
                <EmptyState
                  icon={query.trim() ? Search : Wand2}
                  title={query.trim() ? t("noMatchingLabels") : x("rulesEmpty")}
                  description={
                    query.trim()
                      ? t("noMatchingLabelsNote")
                      : x("rulesEmptyNote")
                  }
                  className="border-0 bg-background py-12"
                  action={
                    query.trim() ? (
                      <Button variant="outline" onClick={() => setQuery("")}>
                        {t("clearLabelSearch")}
                      </Button>
                    ) : (
                      <Button
                        variant="soft"
                        onClick={createRule}
                        disabled={!ready}
                      >
                        <Plus aria-hidden="true" />
                        {x("ruleNew")}
                      </Button>
                    )
                  }
                />
              ) : (
                <ul className="grid gap-3 md:grid-cols-2">
                  {visibleRules.map((rule) => (
                    <RuleCard
                      key={rule.id}
                      rule={rule}
                      labels={labels}
                      accounts={accounts}
                      onEdit={() => {
                        setSaved("");
                        setRuleEditor({ rule });
                      }}
                      onImpact={() => {
                        setSaved("");
                        setImpact(rule);
                      }}
                    />
                  ))}
                </ul>
              )}
            </>
          ) : (
            <>
              <p className="mb-4 text-[13px] leading-5 text-muted-foreground">
                {t(
                  type === "tag" ? "tagsDescription" : "categoriesDescription",
                )}
              </p>
              {!filtered.length ? (
                <EmptyState
                  icon={query.trim() ? Search : Tags}
                  title={t(
                    query.trim()
                      ? "noMatchingLabels"
                      : type === "tag"
                        ? "emptyTags"
                        : "emptyCategories",
                  )}
                  description={t(
                    query.trim()
                      ? "noMatchingLabelsNote"
                      : type === "tag"
                        ? "emptyTagsNote"
                        : "emptyCategoriesNote",
                  )}
                  className="border-0 bg-background py-12"
                  action={
                    query.trim() ? (
                      <Button variant="outline" onClick={() => setQuery("")}>
                        {t("clearLabelSearch")}
                      </Button>
                    ) : (
                      <Button
                        variant="soft"
                        onClick={createLabel}
                        disabled={!ready}
                      >
                        <Plus aria-hidden="true" />
                        {t(type === "tag" ? "newTag" : "newCategory")}
                      </Button>
                    )
                  }
                />
              ) : (
                <ul
                  className={cn(
                    "grid gap-3",
                    type === "tag"
                      ? "sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
                      : "md:grid-cols-2 xl:grid-cols-3",
                  )}
                >
                  {filtered.map((label) => {
                    const parent = byId.get(label.parentId ?? "");
                    return (
                      <li key={label.id} className="min-w-0">
                        <button
                          type="button"
                          disabled={!ready}
                          aria-label={`${t(type === "tag" ? "editTag" : "editCategory")}: ${label.name}`}
                          onClick={() => {
                            setSaved("");
                            setEditor({ type: label.type, label });
                          }}
                          className="group flex h-full min-h-20 w-full items-center gap-3 rounded-xl border border-divider p-3 text-start transition-colors hover:border-primary/50 hover:bg-primary-soft/30 disabled:opacity-60"
                        >
                          <span
                            className={cn(
                              "flex size-11 shrink-0 items-center justify-center rounded-xl",
                              type === "tag"
                                ? "bg-sky-soft text-sky"
                                : "bg-primary-soft text-primary",
                            )}
                          >
                            <LabelIcon
                              icon={label.icon ?? defaultLabelIcon(label.type)}
                              className="size-5"
                            />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-medium break-words">
                              {label.name}
                            </span>
                            {type === "category" && (
                              <span className="mt-0.5 flex items-start gap-1 text-xs leading-4 text-muted-foreground">
                                {parent && (
                                  <ArrowUpRight
                                    aria-hidden="true"
                                    className="size-3.5 shrink-0"
                                  />
                                )}
                                <span className="break-words">
                                  {parent
                                    ? t("subcategoryOf", { name: parent.name })
                                    : t("topLevelCategory")}
                                </span>
                              </span>
                            )}
                            {!!usage[label.id] && (
                              <span className="mt-0.5 block text-xs leading-4 text-muted-foreground">
                                {x("labelUsage", { count: usage[label.id]! })}
                              </span>
                            )}
                          </span>
                          <PencilLine
                            aria-hidden="true"
                            className="size-4 shrink-0 text-muted-foreground group-hover:text-primary"
                          />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}
        </div>
      </section>
      {editor && (
        <LabelEditor
          labels={labels}
          type={editor.type}
          label={editor.label}
          usage={editor.label ? (usage[editor.label.id] ?? 0) : 0}
          onClose={() => setEditor(null)}
          onSaved={() => {
            setEditor(null);
            setSaved(t("labelSaved"));
            router.refresh();
          }}
          onRemoved={(affected) => {
            setEditor(null);
            setSaved(x("labelDeleted", { count: affected }));
            router.refresh();
          }}
        />
      )}
      {ruleEditor && (
        <Modal
          title={x(ruleEditor.rule ? "ruleEdit" : "ruleNew")}
          size="lg"
          onClose={() => setRuleEditor(null)}
        >
          <RuleEditor
            rule={ruleEditor.rule}
            labels={labels}
            accounts={accounts}
            onSaved={() => {
              setRuleEditor(null);
              setSaved(x("ruleSaved"));
              router.refresh();
            }}
            onRemoved={() => {
              setRuleEditor(null);
              setSaved(x("ruleDeleted"));
              router.refresh();
            }}
          />
        </Modal>
      )}
      {impact && (
        <Modal
          title={x("ruleImpactTitle", { name: impact.name })}
          size="lg"
          onClose={() => setImpact(null)}
        >
          <RuleImpact
            rule={impact}
            labels={labels}
            onApplied={(affected) => {
              setImpact(null);
              setSaved(x("ruleApplied", { count: affected }));
              router.refresh();
            }}
          />
        </Modal>
      )}
    </>
  );
}
