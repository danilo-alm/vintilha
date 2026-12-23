"use client";
import { inset } from "@/components/ui/card";
import { MoneyInput } from "@/components/ui/money-input";

import { useTranslations } from "next-intl";
import { Check, Plus, Split, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, type SelectOption } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { splitBalance } from "../read-models/split-balance";
import { MoneyValue } from "./money-value";
import { Input } from "@/components/ui/input";

export interface SplitPart {
  /** Stable across edits; a part saved earlier keeps its server id too. */
  key: string;
  id?: string;
  categoryId: string;
  amount: string;
  note: string;
}

const partLimit = 20;

/** Parts of one entry. The total stays in the form's amount field; here only its division. */
export function SplitEditor({
  total,
  currency,
  parts,
  categories,
  showError,
  onChange,
  onRemove,
}: {
  total: string;
  currency: string;
  parts: SplitPart[];
  categories: SelectOption[];
  showError: boolean;
  onChange: (parts: SplitPart[]) => void;
  onRemove: () => void;
}) {
  const x = useTranslations("LedgerExtras");
  const balance = splitBalance(total, parts);
  const update = (key: string, change: Partial<SplitPart>) =>
    onChange(
      parts.map((part) => (part.key === key ? { ...part, ...change } : part)),
    );
  const firstEmpty = parts.find((part) => !part.amount.trim());
  return (
    <div
      role="group"
      aria-labelledby="split-title"
      className={cn(inset, "min-w-0 p-3")}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <p
          id="split-title"
          className="flex items-center gap-1.5 text-[13px] leading-5 font-medium"
        >
          <Split aria-hidden="true" className="size-4 text-muted-foreground" />
          {x("splitTitle")}
        </p>
        <Button variant="ghost" size="sm" onClick={onRemove}>
          {x("splitRemove")}
        </Button>
      </div>
      <ul className="mt-2 space-y-2.5">
        {parts.map((part, index) => {
          const number = index + 1;
          // On wide forms the captions repeat only for assistive technology.
          const caption = cn(
            "text-xs leading-4 text-muted-foreground",
            index > 0 && "@lg:sr-only",
          );
          return (
            <li
              key={part.key}
              className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 gap-y-2 rounded-lg bg-subtle/60 p-2.5 @lg:grid-cols-[minmax(0,1.2fr)_7rem_minmax(0,1fr)_auto] @lg:items-end @lg:bg-transparent @lg:p-0"
            >
              <div className="col-span-2 min-w-0 @lg:col-span-1">
                <label
                  htmlFor={`split-category-${part.key}`}
                  className={caption}
                >
                  {x("splitCategory", { number })}
                </label>
                <Select
                  id={`split-category-${part.key}`}
                  className="mt-1.5"
                  value={part.categoryId}
                  onValueChange={(categoryId) =>
                    update(part.key, { categoryId })
                  }
                  options={categories}
                />
              </div>
              <div className="min-w-0">
                <label htmlFor={`split-amount-${part.key}`} className={caption}>
                  {x("splitAmount", { number })}
                </label>
                <MoneyInput
                  currency={currency}
                  id={`split-amount-${part.key}`}
                  className="mt-1.5"
                  autoComplete="off"
                  aria-invalid={showError && !part.amount.trim()}
                  value={part.amount}
                  onValueChange={(value) => update(part.key, { amount: value })}
                />
              </div>
              <div className="col-span-2 row-start-3 min-w-0 @lg:col-span-1 @lg:row-start-auto">
                <label htmlFor={`split-note-${part.key}`} className={caption}>
                  {x("splitNote", { number })}
                </label>
                <Input
                  id={`split-note-${part.key}`}
                  className="mt-1.5"
                  maxLength={120}
                  autoComplete="off"
                  placeholder={x("splitNotePlaceholder")}
                  value={part.note}
                  onChange={(event) =>
                    update(part.key, { note: event.currentTarget.value })
                  }
                />
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="col-start-2 row-start-2 self-end @lg:col-start-auto @lg:row-start-auto"
                aria-label={x("splitRemovePart", { number })}
                disabled={parts.length <= 2}
                onClick={() =>
                  onChange(parts.filter((item) => item.key !== part.key))
                }
              >
                <X aria-hidden="true" />
              </Button>
            </li>
          );
        })}
      </ul>
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <Button
          variant="ghost"
          size="sm"
          disabled={parts.length >= partLimit}
          onClick={() =>
            onChange([
              ...parts,
              {
                key: crypto.randomUUID(),
                categoryId: "",
                amount: "",
                note: "",
              },
            ])
          }
        >
          <Plus aria-hidden="true" />
          {x("splitAdd")}
        </Button>
        <div className="flex min-w-0 flex-wrap items-center justify-end gap-x-2">
          <p
            aria-live="polite"
            className={cn(
              "flex items-center gap-1 text-[13px] leading-5 font-medium",
              balance.state === "closed" && "text-success",
              (balance.state === "over" || balance.state === "invalidPart") &&
                "text-danger",
              balance.state === "noTotal" && "text-muted-foreground",
            )}
          >
            {balance.state === "closed" ? (
              <>
                <Check aria-hidden="true" className="size-4 shrink-0" />
                {x("splitClosed")}
              </>
            ) : balance.state === "noTotal" ? (
              x("splitNoTotal")
            ) : balance.state === "invalidPart" ? (
              x("splitInvalidPart")
            ) : (
              <>
                {x(balance.state === "over" ? "splitOver" : "splitMissing")}{" "}
                <MoneyValue value={balance.difference} currency={currency} />
              </>
            )}
          </p>
          {balance.state === "missing" && firstEmpty && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                update(firstEmpty.key, {
                  amount: total.includes(",")
                    ? balance.difference.replace(".", ",")
                    : balance.difference,
                })
              }
            >
              {x("splitFill")}
            </Button>
          )}
        </div>
      </div>
      {showError && (
        <p role="alert" className="mt-1.5 text-[13px] text-danger">
          {x("splitError")}
        </p>
      )}
    </div>
  );
}
