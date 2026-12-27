"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ArrowUpRight, PencilLine, Plus, Search, Wand2 } from "lucide-react";
import { notify } from "@/lib/notify";
import { OrganizationIcon } from "@/components/icons";
import { useHydrated } from "@/lib/use-hydrated";
import { cn } from "@/lib/utils";
import { AreaTabs } from "@/components/ui/area-nav";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import type { Label, Rule } from "../domain/ledger";
import { labelHref } from "../presentation/filters-query";
import { defaultLabelIcon, type LabelType } from "../domain/label-icon";
import { LabelIcon } from "./label-icon";
import { LabelEditor } from "./label-editor";
import { Modal } from "./modal";
import { RuleCard, RuleEditor, RuleImpact, type RuleAccount } from "./rules";
import { categoriesInOrder } from "../domain/categories";
import { StarterCategories } from "./starter-categories";
import { SearchInput } from "@/components/ui/search-input";
import { MotionList } from "@/components/ui/motion-list";
import { SwitchMotion } from "@/components/ui/switch-motion";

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
  const byId = new Map(labels.map((label) => [label.id, label]));
  const normalize = (text: string) =>
    text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase(locale);
  const group = labels.filter((label) => label.type === type);
  const filtered = categoriesInOrder(group).filter((label) =>
    normalize(
      `${label.name} ${byId.get(label.parentId ?? "")?.name ?? ""}`,
    ).includes(normalize(query.trim())),
  );
  const visibleRules = rules.filter((rule) =>
    normalize(
      `${rule.name} ${rule.matchValue} ${rule.renameTo ?? ""}`,
    ).includes(normalize(query.trim())),
  );
  const createLabel = () => {
    setEditor({ type });
  };
  const createRule = () => {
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
      <AreaTabs
        label={t("organization")}
        panelId="organization-labels"
        value={tab}
        onValueChange={select}
        items={tabs.map((item) => ({
          value: item,
          id: `organization-tab-${item}`,
          label: (
            <>
              {item === "rules"
                ? x("rulesTab")
                : t(item === "tag" ? "tagsGroup" : "categoriesGroup")}
              <span className="text-xs text-muted-foreground tabular-nums">
                {count(item)}
              </span>
            </>
          ),
        }))}
      />
      <PageHeader
        title={x("organizationTitle")}
        description={
          tab === "rules"
            ? x("rulesIntro")
            : tab === "tag"
              ? t("tagsDescription")
              : x("organizationIntro")
        }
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
      <section className="min-w-0" aria-label={t("savedLabels")}>
        <div>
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
          className="mt-3"
        >
          <SwitchMotion value={tab} order={tabs} />
          {tab === "rules" ? (
            <>
              {!visibleRules.length ? (
                <EmptyState
                  icon={query.trim() ? Search : Wand2}
                  title={query.trim() ? t("noMatchingLabels") : x("rulesEmpty")}
                  description={
                    query.trim()
                      ? t("noMatchingLabelsNote")
                      : x("rulesEmptyNote")
                  }
                  className="py-12"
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
                <MotionList of={query} className="grid gap-3 md:grid-cols-2">
                  {visibleRules.map((rule) => (
                    <RuleCard
                      key={rule.id}
                      rule={rule}
                      labels={labels}
                      accounts={accounts}
                      onEdit={() => {
                        setRuleEditor({ rule });
                      }}
                      onImpact={() => {
                        setImpact(rule);
                      }}
                    />
                  ))}
                </MotionList>
              )}
            </>
          ) : (
            <>
              {!filtered.length ? (
                <EmptyState
                  icon={query.trim() ? Search : OrganizationIcon}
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
                  className="py-12"
                  action={
                    query.trim() ? (
                      <Button variant="outline" onClick={() => setQuery("")}>
                        {t("clearLabelSearch")}
                      </Button>
                    ) : (
                      <div className="flex flex-col items-center gap-3">
                        {type === "category" && (
                          <StarterCategories
                            onAdded={() => notify(x("starterAdded"))}
                          />
                        )}
                        <Button
                          variant={type === "category" ? "outline" : "soft"}
                          onClick={createLabel}
                          disabled={!ready}
                        >
                          <Plus aria-hidden="true" />
                          {t(type === "tag" ? "newTag" : "newCategory")}
                        </Button>
                      </div>
                    )
                  }
                />
              ) : (
                <MotionList
                  of={`${tab} ${query}`}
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
                        <div className="group relative flex h-full min-h-20 w-full items-center gap-3 rounded-xl border border-outline bg-card p-3 transition-colors hover:bg-subtle/60 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-primary">
                          <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-subtle text-foreground">
                            <LabelIcon
                              icon={label.icon ?? defaultLabelIcon(label.type)}
                              className="size-5"
                            />
                          </span>
                          <span className="min-w-0 flex-1">
                            <Link
                              href={labelHref(label)}
                              className="block truncate text-sm font-medium transition-colors group-hover:text-primary after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none"
                              title={label.name}
                            >
                              {label.name}
                            </Link>
                            {parent && (
                              <span className="mt-0.5 flex items-start gap-1 text-xs leading-4 text-muted-foreground">
                                <ArrowUpRight
                                  aria-hidden="true"
                                  className="size-3.5 shrink-0"
                                />
                                <span className="break-words">
                                  {t("subcategoryOf", { name: parent.name })}
                                </span>
                              </span>
                            )}
                            {!!usage[label.id] && (
                              <span className="mt-0.5 block text-xs leading-4 text-muted-foreground">
                                {x("labelUsage", { count: usage[label.id]! })}
                              </span>
                            )}
                          </span>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="relative z-10 shrink-0 text-muted-foreground"
                            disabled={!ready}
                            aria-label={`${t(type === "tag" ? "editTag" : "editCategory")}: ${label.name}`}
                            onClick={() =>
                              setEditor({ type: label.type, label })
                            }
                          >
                            <PencilLine aria-hidden="true" />
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </MotionList>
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
            notify(t("labelSaved"));
            router.refresh();
          }}
          onRemoved={(affected) => {
            setEditor(null);
            notify(x("labelDeleted", { count: affected }));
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
              notify(x("ruleSaved"));
              router.refresh();
            }}
            onRemoved={() => {
              setRuleEditor(null);
              notify(x("ruleDeleted"));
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
              notify(x("ruleApplied", { count: affected }));
              router.refresh();
            }}
          />
        </Modal>
      )}
    </>
  );
}
