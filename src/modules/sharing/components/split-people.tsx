"use client";
import { useId } from "react";
import { useTranslations } from "next-intl";
import { Plus, X } from "lucide-react";
import type { Values } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import { FieldError, FieldLegend } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { cn } from "@/lib/utils";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import {
  absoluteAmount,
  isNegative,
  isZeroAmount,
} from "@/modules/transactions/read-models/amounts";
import { shareMethods } from "../domain/sharing";
import {
  ownerKey,
  splitReading,
  startValue,
  wrongNames,
  type SplitRow,
} from "../read-models/sharing-answers";

const maxPeople = 30;

/** Who takes part in a split and with how much; the parts shown are the ones that will be saved. */
export function SplitPeople({
  values,
  people,
  refused,
  onChange,
}: {
  values: Values;
  /** Names already used, offered as suggestions. */
  people: string[];
  /** The person tried to go on with something missing. */
  refused: boolean;
  onChange: (patch: Partial<Values>) => void;
}) {
  const t = useTranslations("Sharing");
  const names = useId();
  const method = values.method as (typeof shareMethods)[number];
  const { rows, shares, remaining } = splitReading(values);
  const wrong = refused ? wrongNames(rows) : [];
  const save = (next: readonly SplitRow[], more: Partial<Values> = {}) =>
    onChange({
      people: JSON.stringify(
        next.map(({ key, person, value }) => ({ key, person, value })),
      ),
      ...more,
    });
  const change = (key: string, patch: Partial<SplitRow>) =>
    save(rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  return (
    <>
      <SegmentedControl
        name={`${names}-method`}
        aria-label={t("method")}
        fill
        className="[&>label]:min-h-11 [&>label]:px-1 pointer-fine:[&>label]:min-h-8"
        value={method}
        onValueChange={(next) =>
          save(
            rows.map((row) => ({ ...row, value: startValue(next) })),
            { method: next },
          )
        }
        options={shareMethods.map((option) => ({
          value: option,
          label: t(`method_${option}`),
        }))}
      />
      <fieldset>
        <FieldLegend className="sr-only">{t("participants")}</FieldLegend>
        <ul className="flex flex-col gap-2">
          {rows.map((row, index) => {
            const mine = row.key === ownerKey;
            const name = mine ? t("you") : row.person.trim() || String(index);
            const bad = wrong.find(({ key }) => key === row.key);
            return (
              <li
                key={row.key}
                className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-subtle/60 p-2"
              >
                <div
                  className={cn(
                    "min-w-0",
                    method === "equal" ? "flex-1 basis-24" : "basis-full",
                  )}
                >
                  {mine ? (
                    <p className="flex min-h-11 items-center px-1 text-sm font-medium pointer-fine:min-h-9">
                      {t("you")}
                    </p>
                  ) : (
                    <Input
                      id={`${names}-${row.key}`}
                      {...(index === 1 && { "data-step-focus": "" })}
                      list={`${names}-people`}
                      autoComplete="off"
                      value={row.person}
                      maxLength={80}
                      placeholder={t("personName")}
                      aria-label={t("personNameOf", { number: index })}
                      aria-invalid={!!bad}
                      aria-describedby={
                        bad ? `${names}-${row.key}-error` : undefined
                      }
                      onChange={(event) =>
                        change(row.key, { person: event.target.value })
                      }
                    />
                  )}
                  {bad && (
                    <FieldError id={`${names}-${row.key}-error`}>
                      {t(bad.repeated ? "personDuplicate" : "personMissing")}
                    </FieldError>
                  )}
                </div>
                {method === "amount" ? (
                  <MoneyInput
                    currency="BRL"
                    value={row.value}
                    aria-label={t("valueOf", { name })}
                    onValueChange={(value) => change(row.key, { value })}
                    className="min-w-24 flex-1"
                    inputClassName="text-end"
                  />
                ) : (
                  method === "proportion" && (
                    <Input
                      inputMode="decimal"
                      value={row.value}
                      placeholder="1"
                      aria-label={t("weightOf", { name })}
                      onChange={(event) =>
                        change(row.key, { value: event.target.value })
                      }
                      className="w-24 shrink-0"
                      inputClassName="text-end"
                    />
                  )
                )}
                {method !== "amount" && (
                  <span className="ms-auto min-w-20 text-end text-[13px] font-semibold tabular-nums">
                    <span className="sr-only">{t("sharePreview")}: </span>
                    <MoneyValue value={row.share} />
                  </span>
                )}
                {rows.length > 2 &&
                  (mine ? (
                    <span
                      aria-hidden="true"
                      className="size-11 shrink-0 pointer-fine:size-9"
                    />
                  ) : (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t("removePerson", { name })}
                      onClick={() =>
                        save(
                          rows.filter((item) => item.key !== row.key),
                          values.payer === row.key ? { payer: ownerKey } : {},
                        )
                      }
                    >
                      <X aria-hidden="true" />
                    </Button>
                  ))}
              </li>
            );
          })}
        </ul>
        <datalist id={`${names}-people`}>
          {people.map((person) => (
            <option key={person} value={person} />
          ))}
        </datalist>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <Button
            variant="ghost"
            size="sm"
            disabled={rows.length >= maxPeople}
            onClick={() =>
              save([
                ...rows,
                {
                  key: crypto.randomUUID(),
                  person: "",
                  value: startValue(method),
                },
              ])
            }
          >
            <Plus aria-hidden="true" />
            {t("addPerson")}
          </Button>
          {remaining !== null && (
            <p
              role="status"
              className={cn(
                "text-[13px] font-medium",
                isZeroAmount(remaining) ? "text-success" : "text-warning",
              )}
            >
              {isZeroAmount(remaining) ? (
                t("amountClosed")
              ) : (
                <>
                  {t(isNegative(remaining) ? "amountOver" : "amountMissing")}{" "}
                  <MoneyValue value={absoluteAmount(remaining)} />
                </>
              )}
            </p>
          )}
        </div>
        {refused && !wrong.length && !shares && (
          <FieldError id={`${names}-shares`}>
            {t(method === "amount" ? "sharesAmount" : "sharesInvalid")}
          </FieldError>
        )}
      </fieldset>
    </>
  );
}
