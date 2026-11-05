"use client";
import { HelpPopover } from "@/components/ui/help-popover";
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ChevronRight, Plus, X } from "lucide-react";
import { useFinancialPrivacy } from "@/components/financial/privacy-provider";
import { normalizeMoney } from "@/components/forms/resource-form";
import { Button } from "@/components/ui/button";
import { FormDialogCancel, useFormDialog } from "@/components/ui/form-dialog";
import { Select } from "@/components/ui/select";
import { formatMoney } from "@/lib/format-money";
import { cn } from "@/lib/utils";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";
import { Money } from "@/modules/transactions/domain/ledger";
import { computeShares, me, shareMethods } from "../domain/sharing";
import { MoneyInput } from "@/components/ui/money-input";
import { Input } from "@/components/ui/input";
import { DateField } from "@/components/ui/date-field";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Field, FieldError, FieldLegend } from "@/components/ui/field";

export interface LinkableEntry {
  id: string;
  date: string;
  dateLabel: string;
  description: string;
  amount: string;
}
type Row = { key: string; person: string; value: string };
const moneyPattern = /^(0|[1-9]\d{0,11})(\.\d{1,2})?$/;
const weightPattern = /^\d{1,12}(\.\d{1,4})?$/;
const positive = (text: string) =>
  moneyPattern.test(text) && new Money(text).gt(0);
const maxPeople = 30;

/**
 * Previews with the same exact function the server applies, so the parts shown are the parts saved.
 * The owner is always in the split: nobody else's access is involved, only names in this space.
 */
export function SplitForm({
  today,
  people,
  entries,
}: {
  today: string;
  /** Names already used, offered as suggestions. */
  people: string[];
  entries: LinkableEntry[];
}) {
  const t = useTranslations("Sharing");
  const locale = useLocale();
  const { hidden } = useFinancialPrivacy();
  const router = useRouter();
  const dialog = useFormDialog();
  const { pending, error, send } = useMutation();
  const requestId = useRef(crypto.randomUUID());
  const nextKey = useRef(1);
  const [description, setDescription] = useState("");
  const [date, setDate] = useState(today);
  const [total, setTotal] = useState("");
  const [entryId, setEntryId] = useState("");
  const [method, setMethod] = useState<(typeof shareMethods)[number]>("equal");
  const [payer, setPayer] = useState("me");
  const [rows, setRows] = useState<Row[]>([
    { key: "me", person: me, value: "1" },
    { key: "p0", person: "", value: "1" },
  ]);
  const [bad, setBad] = useState<string[]>([]);
  const change = (key: string, patch: Partial<Row>) =>
    setRows((list) =>
      list.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );
  const label = (row: Row) => (row.key === "me" ? t("you") : row.person.trim());
  const totalText = normalizeMoney(total);
  const inputs = rows.map((row) => ({
    person: row.key === "me" ? me : row.person.trim() || row.key,
    value: method === "equal" ? null : normalizeMoney(row.value) || "0",
  }));
  const valuesValid =
    method === "equal" ||
    inputs.every((input) =>
      (method === "amount" ? moneyPattern : weightPattern).test(input.value!),
    );
  const shares = useMemo(
    () =>
      positive(totalText) && valuesValid
        ? computeShares(totalText, method, inputs)
        : null,
    // `inputs` is rebuilt on each render from these same values.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [totalText, valuesValid, method, rows],
  );
  const remaining =
    method === "amount" && positive(totalText) && valuesValid
      ? inputs
          .reduce(
            (rest, input) => rest.minus(input.value!),
            new Money(totalText),
          )
          .toFixed(2)
      : null;
  const names = rows
    .filter((row) => row.key !== "me")
    .map((row) => row.person.trim().toLocaleLowerCase());
  const duplicated = (row: Row) =>
    !!row.person.trim() &&
    names.filter((name) => name === row.person.trim().toLocaleLowerCase())
      .length > 1;
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const problems = [
      ...(description.trim() ? [] : ["description"]),
      ...(/^\d{4}-\d{2}-\d{2}$/.test(date) ? [] : ["date"]),
      ...(positive(totalText) ? [] : ["total"]),
      ...rows
        .filter(
          (row) =>
            row.key !== "me" &&
            (!row.person.trim() || row.person.trim() === me || duplicated(row)),
        )
        .map((row) => `person-${row.key}`),
      ...(shares ? [] : ["shares"]),
    ];
    setBad(problems);
    if (problems.length) {
      document
        .getElementById(`split-${problems[0]}`)
        ?.focus({ preventScroll: false });
      return;
    }
    const paidBy = rows.find((row) => row.key === payer) ?? rows[0]!;
    const result = await send("/api/sharing", "POST", {
      requestId: requestId.current,
      entryId: entryId || null,
      description: description.trim(),
      date,
      total: totalText,
      method,
      paidBy: paidBy.key === "me" ? me : paidBy.person.trim(),
      participants: inputs,
    });
    if (!result) return;
    dialog?.complete(t("saved"));
    router.refresh();
  }
  const invalid = (name: string) => bad.includes(name);
  const hint = (name: string, text: string) =>
    invalid(name) && <FieldError>{text}</FieldError>;
  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-3.5">
      <fieldset disabled={pending} className="contents">
        <div>
          <Field
            id="split-total"
            label={t("totalField")}
            help={
              entryId && (
                <HelpPopover label={t("totalField")}>
                  {t("totalLinked")}
                </HelpPopover>
              )
            }
          >
            <MoneyInput
              currency="BRL"
              value={total}
              readOnly={!!entryId}
              data-step-focus
              aria-invalid={invalid("total")}
              className="min-h-14"
              inputClassName="text-2xl font-semibold tracking-tight"
              onValueChange={setTotal}
            />
          </Field>
          {hint("total", t("invalidField"))}
        </div>
        <div className="grid gap-3.5 sm:grid-cols-[minmax(0,1fr)_10rem]">
          <div className="min-w-0">
            <Field id="split-description" label={t("description")}>
              <Input
                value={description}
                maxLength={160}
                aria-invalid={invalid("description")}
                onChange={(e) => setDescription(e.target.value)}
              />
            </Field>
            {hint("description", t("invalidField"))}
          </div>
          <div className="min-w-0">
            <Field id="split-date" label={t("date")}>
              <DateField
                value={date}
                aria-invalid={invalid("date")}
                onChange={(e) => setDate(e.target.value)}
              />
            </Field>
            {hint("date", t("invalidField"))}
          </div>
        </div>
        <fieldset>
          <FieldLegend>{t("method")}</FieldLegend>
          <SegmentedControl
            name="split-method"
            fill
            className="[&>label]:min-h-11 [&>label]:px-1 pointer-fine:[&>label]:min-h-8"
            value={method}
            onValueChange={(option) => {
              setMethod(option);
              setRows((list) =>
                list.map((row) => ({
                  ...row,
                  value: option === "amount" ? "" : "1",
                })),
              );
            }}
            options={shareMethods.map((option) => ({
              value: option,
              label: t(`method_${option}`),
            }))}
          />
        </fieldset>
        <fieldset>
          <FieldLegend className="sr-only">{t("participants")}</FieldLegend>
          <ul className="flex flex-col gap-2">
            {rows.map((row, index) => {
              const share = shares?.[inputs[index]!.person];
              return (
                <li
                  key={row.key}
                  className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-subtle/60 p-2"
                >
                  <div
                    className={cn(
                      "min-w-0",
                      method === "equal"
                        ? "flex-1 basis-24"
                        : "basis-full sm:flex-1 sm:basis-0",
                    )}
                  >
                    {row.key === "me" ? (
                      <p className="flex min-h-11 items-center text-[13px] font-medium pointer-fine:min-h-9">
                        {t("you")}
                      </p>
                    ) : (
                      <Input
                        id={`split-person-${row.key}`}
                        list="split-people"
                        value={row.person}
                        maxLength={80}
                        placeholder={t("personName")}
                        aria-label={t("personNameOf", { number: index })}
                        aria-invalid={invalid(`person-${row.key}`)}
                        onChange={(e) =>
                          change(row.key, { person: e.target.value })
                        }
                      />
                    )}
                    {hint(
                      `person-${row.key}`,
                      duplicated(row)
                        ? t("personDuplicate")
                        : t("invalidField"),
                    )}
                  </div>
                  {method === "amount" ? (
                    <MoneyInput
                      value={row.value}
                      aria-label={t("valueOf", {
                        name: label(row) || String(index),
                      })}
                      onValueChange={(value) => change(row.key, { value })}
                      className="min-w-24 flex-1 sm:w-28 sm:flex-none"
                      inputClassName="text-end"
                    />
                  ) : (
                    method !== "equal" && (
                      <Input
                        inputMode="decimal"
                        value={row.value}
                        placeholder="1"
                        aria-label={t("weightOf", {
                          name: label(row) || String(index),
                        })}
                        onChange={(e) =>
                          change(row.key, { value: e.target.value })
                        }
                        className="w-24 shrink-0"
                        inputClassName="text-end"
                      />
                    )
                  )}
                  {method !== "amount" && (
                    <span className="ms-auto min-w-20 text-end text-[13px] font-semibold tabular-nums">
                      <span className="sr-only">{t("sharePreview")}: </span>
                      <MoneyValue value={share ?? null} />
                    </span>
                  )}
                  {rows.length <= 2 ? null : row.key !== "me" ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t("removePerson", {
                        name: label(row) || String(index),
                      })}
                      onClick={() => {
                        setRows((list) =>
                          list.filter((item) => item.key !== row.key),
                        );
                        if (payer === row.key) setPayer("me");
                      }}
                    >
                      <X aria-hidden="true" />
                    </Button>
                  ) : (
                    <span
                      aria-hidden="true"
                      className="size-11 shrink-0 pointer-fine:size-9"
                    />
                  )}
                </li>
              );
            })}
          </ul>
          <datalist id="split-people">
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
                setRows((list) => [
                  ...list,
                  {
                    key: `p${nextKey.current++}`,
                    person: "",
                    value: method === "amount" ? "" : "1",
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
                  new Money(remaining).isZero()
                    ? "text-success"
                    : "text-warning",
                )}
              >
                {new Money(remaining).isZero() ? (
                  t("amountClosed")
                ) : (
                  <>
                    {t(
                      new Money(remaining).isNegative()
                        ? "amountOver"
                        : "amountMissing",
                    )}{" "}
                    <MoneyValue value={new Money(remaining).abs().toFixed(2)} />
                  </>
                )}
              </p>
            )}
          </div>
          {hint(
            "shares",
            t(method === "amount" ? "sharesAmount" : "sharesInvalid"),
          )}
        </fieldset>
        <Field id="split-payer" label={t("paidBy")}>
          <Select
            value={payer}
            onValueChange={setPayer}
            options={rows
              .filter((row) => row.key === "me" || row.person.trim())
              .map((row) => ({ value: row.key, label: label(row) }))}
          />
        </Field>
        {entries.length > 0 && (
          <details className="group rounded-lg border border-divider px-3">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-[13px] font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring pointer-fine:min-h-9 [&::-webkit-details-marker]:hidden">
              <ChevronRight
                aria-hidden="true"
                className="size-4 shrink-0 transition-transform group-open:rotate-90"
              />
              {t("linkEntry")}
            </summary>
            <div className="pb-3 pt-1">
              <Field id="split-entry" label={t("linkedEntry")}>
                <Select
                  value={entryId}
                  onValueChange={(value) => {
                    setEntryId(value);
                    const entry = entries.find((item) => item.id === value);
                    if (!entry) return;
                    setTotal(entry.amount);
                    setDate(entry.date);
                    if (!description.trim()) setDescription(entry.description);
                  }}
                  options={[
                    { value: "", label: t("linkNone") },
                    ...entries.map((entry) => ({
                      value: entry.id,
                      label: [
                        entry.dateLabel,
                        entry.description,
                        ...(hidden ? [] : [formatMoney(entry.amount, locale)]),
                      ].join(" · "),
                    })),
                  ]}
                />
              </Field>
            </div>
          </details>
        )}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-divider pt-4">
          <FormDialogCancel />
          <Button type="submit" aria-busy={pending}>
            {pending ? t("saving") : t("create")}
          </Button>
        </div>
      </fieldset>
      <MutationError error={error} reviewHref="/app/sharing" />
    </form>
  );
}
