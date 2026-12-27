"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { Check, Search } from "lucide-react";
import { plainText } from "@/lib/plain-text";
import { cn } from "@/lib/utils";
import { NoField } from "./field";
import { DialogSurface } from "./form-dialog";
import { Input } from "./input";
import type { SelectOption } from "./select";

/** More options than this, and a list with groups opens in its own sheet, with a search. */
const manyOptions = 8;

export const opensInSheet = (options: readonly SelectOption[]) =>
  options.length > manyOptions && options.some(({ tree }) => tree);

/** Each group with what it has inside; what is outside the tree comes as a group of its own. */
function groupsOf<T extends SelectOption>(options: readonly T[]) {
  const groups: T[][] = [];
  for (const option of options) {
    if (option.tree?.depth && groups.length) groups.at(-1)!.push(option);
    else groups.push([option]);
  }
  return groups;
}

/**
 * The options of a `Select` that has categories inside categories: from the bottom on a phone, in
 * the middle of a larger screen, always with the search in view. The focus stays in the search and
 * the arrows walk the options, as in any combobox.
 */
export function OptionSheet({
  id,
  options,
  value,
  open,
  onExited,
  onChoose,
  onClose,
  returnFocus,
}: {
  /** Of the list, for the button that opens it. */
  id: string;
  options: readonly SelectOption[];
  value: string;
  open: boolean;
  onExited: () => void;
  onChoose: (value: string) => void;
  onClose: () => void;
  returnFocus: RefObject<HTMLElement | null>;
}) {
  const t = useTranslations("Shared");
  const steps = useTranslations("Steps");
  const dialogId = useId();
  const list = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const wanted = plainText(query);
  const found = useMemo(
    () =>
      options
        .filter(
          ({ label, disabled }) =>
            !disabled && plainText(label).includes(wanted),
        )
        .map((option, index) => ({ ...option, index })),
    [options, wanted],
  );
  const [active, setActive] = useState(() =>
    Math.max(
      found.findIndex((option) => option.value === value),
      0,
    ),
  );
  // On a touch screen the keyboard would cover the list before the person decides to type.
  const [touch] = useState(
    () => window.matchMedia?.("(pointer: coarse)").matches ?? false,
  );
  const optionId = (index: number) => `${id}-${index}`;
  const show = (index: number, block: ScrollLogicalPosition) =>
    document.getElementById(optionId(index))?.scrollIntoView?.({ block });
  const first = useRef(active);
  useEffect(() => {
    // The dialog only has a size after it opens.
    const frame = requestAnimationFrame(() => show(first.current, "center"));
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const walk = (index: number) => {
    setActive(index);
    show(index, "nearest");
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const last = found.length - 1;
    const next = {
      ArrowDown: Math.min(active + 1, last),
      ArrowUp: Math.max(active - 1, 0),
      PageDown: Math.min(active + 8, last),
      PageUp: Math.max(active - 8, 0),
    }[event.key];
    if (next !== undefined && last >= 0) {
      event.preventDefault();
      walk(next);
    } else if (event.key === "Enter" && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (found[active]) onChoose(found[active].value);
    }
  };

  const row = (option: (typeof found)[number]) => {
    const chosen = option.value === value;
    const { name, depth } = option.tree ?? { name: option.label, depth: 0 };
    return (
      <div
        key={option.value}
        id={optionId(option.index)}
        role="option"
        aria-selected={chosen}
        aria-label={option.label}
        data-active={option.index === active || undefined}
        onClick={() => onChoose(option.value)}
        className={cn(
          "flex min-h-11 min-w-0 cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-[15px] leading-5 transition-colors hover:bg-subtle data-active:bg-subtle data-active:outline-2 data-active:-outline-offset-2 data-active:outline-ring",
          depth ? "font-normal" : "font-semibold",
          // Under its group while the tree is whole; a search says where each one belongs instead.
          depth > 0 && !wanted && "ms-8",
          chosen && "bg-primary-soft text-primary data-active:bg-primary-soft",
        )}
      >
        {option.icon && (
          <span
            aria-hidden="true"
            className={cn("shrink-0", !chosen && "text-muted-foreground")}
          >
            {option.icon}
          </span>
        )}
        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          {name}
          {depth > 0 && wanted && (
            <span className="block text-[13px] leading-[1.125rem] text-muted-foreground">
              {option.tree!.within}
            </span>
          )}
        </span>
        {chosen && <Check aria-hidden="true" className="size-4 shrink-0" />}
      </div>
    );
  };

  return createPortal(
    <NoField>
      <DialogSurface
        id={dialogId}
        open={open}
        onExited={onExited}
        title={t("chooseCategory")}
        size="md"
        pending={false}
        onClose={onClose}
        fallbackFocus={returnFocus}
      >
        {() => (
          <div onKeyDown={onKeyDown}>
            <Input
              type="search"
              role="combobox"
              aria-expanded
              aria-controls={id}
              aria-autocomplete="list"
              aria-activedescendant={
                found[active] ? optionId(active) : undefined
              }
              aria-label={t("searchCategory")}
              placeholder={t("searchCategory")}
              leading={<Search aria-hidden="true" />}
              autoComplete="off"
              enterKeyHint="done"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActive(0);
                if (list.current) list.current.scrollTop = 0;
              }}
            />
            <p role="status" className="sr-only">
              {wanted ? t("optionsFound", { count: found.length }) : ""}
            </p>
            {/* A fixed height: fewer options must not move the search. */}
            <div
              ref={list}
              id={id}
              role="listbox"
              aria-label={t("chooseCategory")}
              tabIndex={-1}
              data-step-focus={touch || undefined}
              className="-mx-2 mt-3 h-[min(30rem,62dvh)] overflow-y-auto overscroll-contain outline-none"
            >
              {found.length === 0 && (
                <p className="px-2 py-3 text-sm leading-5 text-muted-foreground">
                  {steps("noChoice")}
                </p>
              )}
              {wanted
                ? found.map(row)
                : groupsOf(found).map((group) => (
                    <div
                      key={group[0]!.value}
                      role="presentation"
                      className="border-b border-divider py-1 last:border-b-0"
                    >
                      {group.map(row)}
                    </div>
                  ))}
            </div>
          </div>
        )}
      </DialogSurface>
    </NoField>,
    document.body,
  );
}
