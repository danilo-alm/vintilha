"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { useTranslations } from "next-intl";
import { Check, ChevronDown, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { Dropdown } from "./dropdown";
import { useFieldControl } from "./field";
import { fieldControl, fieldPanelAction, filterChip } from "./field-styles";
import type { SelectOption } from "./select";

/**
 * Compact multiple choice, built on Dropdown, the same size as Select. Client Component, but it can
 * be rendered from a Server Component when no `onChange` is needed. Opens downward: inside a narrow
 * or right-hand column, pass `align="end"`.
 *
 * - Controlled: `value` + `onChange(values)`. Uncontrolled: `defaultValue`, optional `onChange`.
 * - GET forms: `name` renders one hidden input per value, like `?accountIds=a&accountIds=b`.
 * - Summary: nothing chosen shows `placeholder`; one shows its icon and label; all of them shows
 *   `allLabel`, when given; otherwise `3 {unit}`, such as `unit="contas"`.
 * - `label` is the accessible name. For a visible caption, use `<label htmlFor={id}>`.
 * - Search shows on its own above 8 options; force it with `searchable`. It ignores accents and case.
 *
 * Arrow keys move, Space or Enter toggle, Esc closes, typing on an option jumps to the search.
 */
export type MultiSelectOption = SelectOption;

const normalize = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const emptyValues: readonly string[] = [];

const actionClass = `${fieldPanelAction} aria-disabled:cursor-not-allowed aria-disabled:text-muted-foreground aria-disabled:opacity-60 aria-disabled:hover:bg-transparent`;

export function MultiSelect({
  id: idProp,
  label,
  options,
  value,
  defaultValue = emptyValues,
  onChange,
  onCommit,
  compact,
  chip = false,
  name,
  form,
  placeholder,
  unit,
  allLabel,
  searchable,
  disabled,
  align = "start",
  className,
}: {
  id?: string;
  label: string;
  options: readonly MultiSelectOption[];
  value?: readonly string[];
  defaultValue?: readonly string[];
  onChange?: (values: string[]) => void;
  /** Called once when the panel closes with a different choice, for a filter with no submit. */
  onCommit?: (values: string[]) => void;
  /**
   * Without a frame, for the title line of what it filters: `short` replaces the summary when there
   * is little room and nothing is chosen, and the icon stands alone in the narrowest blocks.
   */
  compact?: { icon: ReactNode; short: string };
  /** A pill as wide as its text, for a filter beside other controls. */
  chip?: boolean;
  name?: string;
  form?: string;
  placeholder?: string;
  /** Plural noun used in the summary from two selected options on. */
  unit?: string;
  allLabel?: string;
  searchable?: boolean;
  disabled?: boolean;
  align?: "start" | "end";
  className?: string;
}) {
  const t = useTranslations("Shared");
  const { id } = useFieldControl({ id: idProp });
  const listId = useId();
  const wrapper = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [localValue, setLocalValue] = useState(defaultValue);
  const [query, setQuery] = useState("");
  const selected = value ?? localValue;
  const openedWith = useRef("");

  useEffect(() => {
    const owner = form
      ? document.getElementById(form)
      : wrapper.current?.closest("form");
    const reset = () => {
      if (value === undefined) setLocalValue(defaultValue);
    };
    owner?.addEventListener("reset", reset);
    return () => owner?.removeEventListener("reset", reset);
  }, [defaultValue, form, value]);

  const chosen = useMemo(() => new Set(selected), [selected]);
  const visible = useMemo(() => {
    const term = normalize(query.trim());
    return term
      ? options.filter((option) => normalize(option.label).includes(term))
      : options;
  }, [options, query]);
  const showSearch = searchable ?? options.length > 8;
  const filtering = query.trim() !== "";
  const selectable = visible.filter((option) => !option.disabled);
  const allVisibleChosen = selectable.every((option) =>
    chosen.has(option.value),
  );
  const single =
    selected.length === 1
      ? options.find((option) => option.value === selected[0])
      : undefined;
  const everything =
    options.length > 0 && options.every((option) => chosen.has(option.value));

  const summary =
    selected.length === 0
      ? (placeholder ?? t("multiPlaceholder"))
      : single
        ? single.label
        : everything && allLabel
          ? allLabel
          : unit
            ? t("multiCount", { count: selected.length, unit })
            : t("multiSelected", { count: selected.length });

  function commit(next: Set<string>) {
    // Stable order, so the same selection always produces the same URL.
    const known = options
      .filter((option) => next.has(option.value))
      .map((option) => option.value);
    const stale = [...next].filter((item) => !known.includes(item));
    const values = [...known, ...stale];
    if (value === undefined) setLocalValue(values);
    onChange?.(values);
  }
  function toggle(item: string) {
    const next = new Set(chosen);
    if (!next.delete(item)) next.add(item);
    commit(next);
  }
  function selectAll() {
    if (!allVisibleChosen)
      commit(new Set([...chosen, ...selectable.map((option) => option.value)]));
  }
  function clear() {
    if (selected.length > 0) commit(new Set());
  }
  function onSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    // Enter must not submit the surrounding form; Home and End keep moving the caret.
    if (event.key === "Enter") event.preventDefault();
    if (event.key === "Home" || event.key === "End") event.stopPropagation();
  }
  function onListKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!showSearch) return;
    const first = event.currentTarget.querySelector(
      '[role^="menuitem"]:not([disabled])',
    );
    if (event.key === "ArrowUp" && document.activeElement === first) {
      event.preventDefault();
      event.stopPropagation();
      search.current?.focus();
    } else if (
      event.key.length === 1 &&
      event.key !== " " &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      search.current?.focus();
    }
  }

  return (
    <div ref={wrapper} className={cn("min-w-0", className)}>
      {name &&
        !disabled &&
        selected.map((item) => (
          <input
            key={item}
            type="hidden"
            name={name}
            form={form}
            value={item}
            readOnly
          />
        ))}
      <Dropdown
        id={id}
        label={t("multiSummary", { label, summary })}
        panelRole="dialog"
        align={align}
        disabled={disabled}
        onOpenChange={(open) => {
          if (open) openedWith.current = selected.join();
          else {
            setQuery("");
            if (selected.join() !== openedWith.current)
              onCommit?.([...selected]);
          }
        }}
        triggerClassName={cn(
          compact
            ? "group w-full justify-end gap-1 px-1.5 text-[13px] text-foreground"
            : chip
              ? filterChip(selected.length > 0)
              : fieldControl,
          !compact &&
            !chip &&
            "group justify-between gap-2 px-3 py-1.5 text-start font-normal hover:bg-card focus-visible:outline-none aria-expanded:border-primary aria-expanded:ring-2 aria-expanded:ring-primary/20",
        )}
        panelClassName={cn("min-w-64 p-0", compact || chip ? "w-72" : "w-full")}
        trigger={
          compact ? (
            <>
              <span
                aria-hidden="true"
                className="relative shrink-0 text-muted-foreground [&_svg]:size-4"
              >
                {compact.icon}
                {selected.length > 0 && (
                  <span className="absolute -end-1 -top-1 size-2 rounded-full bg-primary @min-[19rem]:hidden" />
                )}
              </span>
              <span className="hidden min-w-0 truncate @min-[19rem]:block @min-[30rem]:hidden">
                {selected.length === 0 ? compact.short : summary}
              </span>
              <span className="hidden min-w-0 truncate @min-[30rem]:block">
                {summary}
              </span>
              <ChevronDown
                aria-hidden="true"
                className="hidden size-3.5 shrink-0 text-muted-foreground @min-[19rem]:block"
              />
            </>
          ) : (
            <>
              <span className="flex min-w-0 flex-1 items-center gap-2">
                {single?.icon && (
                  <span aria-hidden="true" className="shrink-0">
                    {single.icon}
                  </span>
                )}
                <span
                  className={cn(
                    "truncate",
                    // "All of them" is an answer; only a missing one reads as a placeholder.
                    selected.length === 0 &&
                      !allLabel &&
                      "text-muted-foreground",
                  )}
                >
                  {summary}
                </span>
              </span>
              <ChevronDown
                aria-hidden="true"
                className="size-4 shrink-0 text-muted-foreground transition-transform group-aria-expanded:rotate-180"
              />
            </>
          )
        }
      >
        {() => (
          <>
            {showSearch && (
              <div className="relative border-b border-divider p-1">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <input
                  ref={search}
                  type="search"
                  maxLength={160}
                  data-dropdown-initial-focus
                  aria-label={t("multiSearch")}
                  aria-controls={listId}
                  placeholder={t("multiSearch")}
                  value={query}
                  onChange={(event) => setQuery(event.currentTarget.value)}
                  onKeyDown={onSearchKeyDown}
                  className="min-h-11 w-full rounded-md bg-transparent ps-8 pe-2 text-base outline-none focus-visible:bg-subtle sm:text-sm pointer-fine:min-h-8 [&::-webkit-search-cancel-button]:appearance-none"
                />
              </div>
            )}
            <div
              id={listId}
              role="menu"
              aria-label={label}
              onKeyDown={onListKeyDown}
            >
              {selectable.length > 0 && (
                <div
                  role="none"
                  className="flex gap-1 border-b border-divider p-1"
                >
                  <button
                    type="button"
                    role="menuitem"
                    tabIndex={-1}
                    aria-disabled={allVisibleChosen}
                    onClick={selectAll}
                    className={actionClass}
                  >
                    {filtering ? t("multiSelectVisible") : t("multiSelectAll")}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    tabIndex={-1}
                    aria-disabled={selected.length === 0}
                    onClick={clear}
                    className={actionClass}
                  >
                    {t("multiClear")}
                  </button>
                </div>
              )}
              {visible.length > 0 && (
                <div role="none" className="max-h-64 overflow-y-auto p-1">
                  {visible.map((option) => {
                    const on = chosen.has(option.value);
                    return (
                      <button
                        key={option.value}
                        type="button"
                        role="menuitemcheckbox"
                        aria-checked={on}
                        tabIndex={-1}
                        disabled={option.disabled}
                        onClick={() => toggle(option.value)}
                        className="flex min-h-11 w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-start text-[13px] leading-5 text-foreground transition-colors pointer-fine:min-h-8 hover:bg-subtle focus-visible:bg-subtle focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
                      >
                        <span
                          aria-hidden="true"
                          className={cn(
                            "flex size-4 shrink-0 items-center justify-center rounded border",
                            on
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-input bg-card",
                          )}
                        >
                          {on && <Check className="size-3" strokeWidth={3} />}
                        </span>
                        {option.icon && (
                          <span aria-hidden="true" className="shrink-0">
                            {option.icon}
                          </span>
                        )}
                        <span className="min-w-0 flex-1 break-words">
                          {option.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            {showSearch && (
              <p
                role="status"
                className={
                  visible.length === 0
                    ? "px-3 py-3 text-center text-[13px] text-muted-foreground"
                    : "sr-only"
                }
              >
                {filtering ? t("multiResults", { count: visible.length }) : ""}
              </p>
            )}
          </>
        )}
      </Dropdown>
    </div>
  );
}
