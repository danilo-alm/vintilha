"use client";

import {
  forwardRef,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type ReactNode,
} from "react";
import * as SelectPrimitive from "@radix-ui/react-select";
import { AlertCircle, Check, ChevronDown, ChevronUp } from "lucide-react";
import { useHydrated } from "@/lib/use-hydrated";
import { cn } from "@/lib/utils";
import { useFieldControl } from "./field";
import { fieldControl, fieldPanel } from "./field-styles";
import { LeaveBehind } from "./leave-behind";
import { OptionSheet, opensInSheet } from "./option-sheet";
import { useFormDialog } from "./form-dialog-context";

export interface SelectOption {
  value: string;
  label: string;
  icon?: ReactNode;
  disabled?: boolean;
  /** Place in a tree, such as a subcategory; a long list of these opens in a sheet with a search. */
  tree?: { name: string; depth: number; within: string };
}

export interface SelectProps extends Omit<
  ComponentPropsWithoutRef<"button">,
  "value" | "defaultValue" | "onChange" | "children" | "type"
> {
  /** Taken from the surrounding Field when absent. */
  id?: string;
  options: readonly SelectOption[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  portalContainer?: HTMLElement | null;
  /** Takes the place of the field: the button shows this, and its look is `className` alone. */
  trigger?: ReactNode;
}

// Radix items require nonempty values. Encode every option, including "", so
// arbitrary application IDs cannot collide with a reserved empty-option value.
const encode = (value: string) => `option:${value}`;

export const Select = forwardRef<HTMLButtonElement, SelectProps>(
  function Select(
    {
      id: idProp,
      options,
      value,
      defaultValue,
      onValueChange,
      placeholder = "—",
      portalContainer,
      trigger,
      name,
      form,
      disabled,
      className,
      ...props
    },
    ref,
  ) {
    const dialog = useFormDialog();
    const field = useFieldControl({
      id: idProp,
      "aria-describedby": props["aria-describedby"],
      "aria-invalid": props["aria-invalid"],
    });
    const { id } = field;
    const initialValue = defaultValue ?? options[0]?.value ?? "";
    const [localValue, setLocalValue] = useState(initialValue);
    const button = useRef<HTMLButtonElement>(null);
    const [open, setOpen] = useState(false);
    const [menu, setMenu] = useState<HTMLDivElement | null>(null);
    const restoreOutside = useRef<(() => void) | null>(null);
    const restoreWhenEnabled = useRef(false);
    const sheetId = useId();
    const [sheet, setSheet] = useState(false);
    const ready = useHydrated();
    const selectedValue = value ?? localValue;
    const selected = options.find((option) => option.value === selectedValue);
    const unavailable = disabled || !ready || options.length === 0;
    useImperativeHandle(ref, () => button.current!);
    useEffect(() => {
      if (!unavailable && restoreWhenEnabled.current) {
        restoreWhenEnabled.current = false;
        if (document.activeElement === document.body)
          button.current?.focus({ preventScroll: true });
      }
    }, [unavailable]);
    useEffect(() => {
      const owner = button.current?.form;
      const reset = () => {
        if (value === undefined) setLocalValue(initialValue);
      };
      owner?.addEventListener("reset", reset);
      return () => owner?.removeEventListener("reset", reset);
    }, [initialValue, value]);
    useEffect(() => {
      if (!menu || !open) return;
      // Radix hides the background from assistive technology; native inert
      // also prevents background controls from remaining keyboard-focusable.
      const changed: HTMLElement[] = [];
      let current: HTMLElement | null = menu;
      while (current && current !== document.body) {
        for (const sibling of current.parentElement?.children ?? []) {
          if (
            sibling !== current &&
            sibling instanceof HTMLElement &&
            !sibling.inert
          ) {
            sibling.inert = true;
            changed.push(sibling);
          }
        }
        current = current.parentElement;
      }
      let active = true;
      const undo = () => {
        if (!active) return;
        active = false;
        for (const element of changed) element.inert = false;
      };
      restoreOutside.current = undo;
      return undo;
    }, [menu, open]);

    const choose = (next: string) => {
      if (value === undefined) setLocalValue(next);
      onValueChange?.(next);
    };
    const look = trigger
      ? className
      : cn(
          fieldControl,
          "group flex items-center justify-between gap-2 px-3 py-1.5 text-start data-[state=open]:border-primary data-[state=open]:ring-2 data-[state=open]:ring-primary/20",
          className,
        );
    const face = trigger ?? (
      <>
        <span className="pointer-events-none min-w-0 flex-1 truncate">
          {selected ? (
            <span className="inline-flex max-w-full min-w-0 items-center gap-2 align-bottom">
              {selected.icon && (
                <span aria-hidden="true" className="shrink-0">
                  {selected.icon}
                </span>
              )}
              <span className="truncate">{selected.label}</span>
            </span>
          ) : (
            placeholder
          )}
        </span>
        <AlertCircle
          aria-hidden="true"
          className="hidden size-4 shrink-0 text-danger group-aria-invalid:block"
        />
        <ChevronDown
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180"
        />
      </>
    );

    return (
      <>
        {name && (
          <input
            type="hidden"
            name={name}
            form={form}
            value={selectedValue}
            disabled={disabled}
            readOnly
          />
        )}
        {opensInSheet(options) ? (
          <>
            <button
              {...props}
              {...field}
              ref={button}
              type="button"
              role="combobox"
              form={form}
              disabled={unavailable}
              aria-haspopup="dialog"
              aria-expanded={open}
              aria-controls={open ? sheetId : undefined}
              data-state={open ? "open" : "closed"}
              className={look}
              onClick={() => {
                setSheet(true);
                setOpen(true);
              }}
            >
              {face}
            </button>
            {sheet && (
              <OptionSheet
                id={sheetId}
                options={options}
                value={selectedValue}
                open={open}
                onExited={() => setSheet(false)}
                onChoose={(next) => {
                  setOpen(false);
                  if (next !== selectedValue) choose(next);
                }}
                onClose={() => setOpen(false)}
                returnFocus={button}
              />
            )}
          </>
        ) : (
          <SelectPrimitive.Root
            open={open}
            onOpenChange={(next) => {
              // Release the background in the same event as dismissal, before
              // subsequent input can reach a field that is still inert.
              if (!next) restoreOutside.current?.();
              setOpen(next);
            }}
            value={encode(selectedValue)}
            disabled={unavailable}
            onValueChange={(next) => {
              choose(next.slice("option:".length));
            }}
          >
            <SelectPrimitive.Trigger
              {...props}
              {...field}
              ref={button}
              form={form}
              className={look}
            >
              {face}
            </SelectPrimitive.Trigger>
            <SelectPrimitive.Portal
              container={portalContainer ?? dialog?.container}
            >
              <SelectPrimitive.Content
                ref={setMenu}
                position="popper"
                sideOffset={4}
                collisionPadding={12}
                aria-labelledby={id}
                onCloseAutoFocus={(event) => {
                  restoreOutside.current?.();
                  if (button.current?.matches(":disabled")) {
                    restoreWhenEnabled.current = true;
                    event.preventDefault();
                  }
                }}
                className={cn(
                  "motion-panel z-50 max-h-[min(22rem,var(--radix-select-content-available-height))] w-[var(--radix-select-trigger-width)] max-w-[calc(100vw-1.5rem)] overflow-hidden",
                  // Such a button may be narrower than its options.
                  trigger && "min-w-56",
                  fieldPanel,
                )}
              >
                <SelectPrimitive.ScrollUpButton className="flex h-8 items-center justify-center bg-card text-muted-foreground">
                  <ChevronUp aria-hidden="true" className="size-4" />
                </SelectPrimitive.ScrollUpButton>
                <SelectPrimitive.Viewport className="p-1">
                  {options.map((option) => (
                    <SelectPrimitive.Item
                      key={option.value}
                      value={encode(option.value)}
                      disabled={option.disabled}
                      textValue={option.label}
                      className="relative flex min-h-11 cursor-default items-center gap-2.5 rounded-md py-1.5 ps-2.5 pe-9 pointer-fine:min-h-8 text-sm leading-5 [overflow-wrap:anywhere] outline-none [&>span]:min-w-0 select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[state=checked]:font-medium data-[highlighted]:bg-primary data-[highlighted]:text-primary-foreground"
                    >
                      <SelectPrimitive.ItemText>
                        <span className="inline-flex min-w-0 items-center gap-3">
                          {option.icon && (
                            <span aria-hidden="true" className="shrink-0">
                              {option.icon}
                            </span>
                          )}
                          <span className="min-w-0">{option.label}</span>
                        </span>
                      </SelectPrimitive.ItemText>
                      <SelectPrimitive.ItemIndicator className="absolute end-3 flex items-center">
                        <Check aria-hidden="true" className="size-4" />
                      </SelectPrimitive.ItemIndicator>
                    </SelectPrimitive.Item>
                  ))}
                </SelectPrimitive.Viewport>
                <LeaveBehind />
                <SelectPrimitive.ScrollDownButton className="flex h-8 items-center justify-center bg-card text-muted-foreground">
                  <ChevronDown aria-hidden="true" className="size-4" />
                </SelectPrimitive.ScrollDownButton>
              </SelectPrimitive.Content>
            </SelectPrimitive.Portal>
          </SelectPrimitive.Root>
        )}
      </>
    );
  },
);
