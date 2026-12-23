"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import { fieldPanel } from "./field-styles";
import { useFloatingPlacement } from "./floating-panel";
import { Input, type InputProps } from "./input";

/** The options, over the edge of the dialog and as wide as the field. */
function SuggestionList({
  anchor,
  list,
  id,
  label,
  children,
}: {
  anchor: HTMLElement;
  list: RefObject<HTMLUListElement | null>;
  id: string;
  label: string;
  children: ReactNode;
}) {
  useFloatingPlacement(list, anchor, true);
  return createPortal(
    <ul
      ref={list}
      id={id}
      role="listbox"
      aria-label={label}
      className={cn(
        "more-below fixed z-50 overflow-y-auto overscroll-contain p-1",
        fieldPanel,
      )}
    >
      {children}
    </ul>,
    anchor.closest("dialog") ?? document.body,
  );
}

/**
 * A plain text field with suggestions: what the person types stands unless they choose one.
 * Follows the ARIA combobox pattern. The list floats over the fields below, so the dialog around
 * them keeps its size; it may leave the dialog, whose edge would cut it. `options` are the ones for
 * the current text, and `children` float with the field, such as the status of a search.
 */
export function SuggestionInput<T>({
  value,
  onValueChange,
  options,
  open,
  onOpenChange,
  optionKey,
  renderOption,
  onChoose,
  listLabel,
  children,
  onBlur,
  ...props
}: Omit<InputProps, "value" | "onChange" | "onKeyDown" | "role"> & {
  value: string;
  onValueChange: (value: string) => void;
  options: readonly T[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  optionKey: (option: T) => string;
  renderOption: (option: T) => ReactNode;
  onChoose: (option: T) => void;
  listLabel: string;
  children?: ReactNode;
}) {
  const listId = useId();
  const [active, setActive] = useState(-1);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const showList = open && options.length > 0;
  const optionId = (index: number) => `${listId}-option-${index}`;
  useEffect(() => {
    if (showList && active >= 0)
      list.current?.children[active]?.scrollIntoView?.({ block: "nearest" });
  }, [active, showList]);
  function close() {
    onOpenChange(false);
    setActive(-1);
  }
  function choose(index: number) {
    const option = options[index];
    if (option === undefined) return;
    close();
    onChoose(option);
  }

  return (
    <div ref={setAnchor} className="relative min-w-0">
      <Input
        {...props}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls={showList ? listId : undefined}
        aria-activedescendant={
          showList && active >= 0 ? optionId(active) : undefined
        }
        autoComplete="off"
        value={value}
        onChange={(event) => {
          onValueChange(event.target.value);
          setActive(-1);
          onOpenChange(true);
        }}
        onBlur={(event) => {
          close();
          onBlur?.(event);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            if (!options.length) return;
            event.preventDefault();
            onOpenChange(true);
            const step = event.key === "ArrowDown" ? 1 : -1;
            setActive((current) =>
              current < 0
                ? step > 0
                  ? 0
                  : options.length - 1
                : (current + step + options.length) % options.length,
            );
          } else if (event.key === "Enter" && showList && active >= 0) {
            event.preventDefault();
            choose(active);
          } else if (event.key === "Escape" && showList) {
            // Closing the list must not also close the dialog around it.
            event.preventDefault();
            event.stopPropagation();
            close();
          }
        }}
      />
      {showList && anchor && (
        <SuggestionList
          // Another answer has another height, so it is placed again.
          key={options.map(optionKey).join()}
          anchor={anchor}
          list={list}
          id={listId}
          label={listLabel}
        >
          {options.map((option, index) => (
            <li
              key={optionKey(option)}
              id={optionId(index)}
              role="option"
              aria-selected={index === active}
              // Pressing must not blur the field first, or the list closes before the choice lands.
              onPointerDown={(event) => event.preventDefault()}
              onClick={() => choose(index)}
              onPointerMove={(event) => {
                if (event.pointerType === "mouse") setActive(index);
              }}
              className={cn(
                "flex min-h-11 cursor-pointer flex-col justify-center rounded-md px-2.5 py-1.5 pointer-fine:min-h-9",
                index === active &&
                  "bg-subtle forced-colors:outline-2 forced-colors:-outline-offset-2 forced-colors:outline-[Highlight]",
              )}
            >
              {renderOption(option)}
            </li>
          ))}
        </SuggestionList>
      )}
      {children}
    </div>
  );
}
