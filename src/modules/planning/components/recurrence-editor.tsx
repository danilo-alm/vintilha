"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  answerLines,
  DayLine,
  MenuLine,
  OptionalDayLine,
  PillLine,
} from "@/components/forms/answer-lines";
import { BigMoney } from "@/components/forms/big-money";
import { OneScreenForm, twoFields } from "@/components/forms/one-screen-form";
import { useFormDraft } from "@/components/forms/use-form-draft";
import { StateDot } from "@/components/financial/state-dot";
import { DateField } from "@/components/ui/date-field";
import { Field } from "@/components/ui/field";
import { useFormDialog } from "@/components/ui/form-dialog-context";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { focusFirstInvalid } from "@/lib/focus-first-invalid";
import { notify } from "@/lib/notify";
import { useRecordDay } from "@/lib/use-day-month";
import { useFormatter } from "next-intl";
import {
  accountOptions,
  type PayAccount,
} from "@/modules/cards/components/pay-accounts";
import { LabelIcon } from "@/modules/transactions/components/label-icon";
import { useMutation } from "@/modules/transactions/components/mutation";
import type { LabelIconKey } from "@/modules/transactions/domain/label-icon";
import { intervalLimit } from "../contracts/validation";
import {
  recurrenceUnits,
  type Recurrence,
  type RecurrenceDetails,
  type RecurrenceUnit,
} from "../domain/recurrence";
import {
  firstOccurrence,
  openParts,
  recurrenceAnswers,
  recurrenceDetailsOf,
  recurrenceProblems,
  type RecurrencePart,
} from "../read-models/recurrence-answers";
import { RecurrenceSentence } from "./recurrence-sentence";

type Series = Omit<Recurrence, "exceptions" | "links">;
const review = "/app/planning/agenda";
const usualCadences = ["1-month", "1-week", "2-week", "1-year"];

/**
 * A bill or income that repeats, written as a sentence: the part one taps is answered right below
 * it. The one that exists changes in place ("edit") or from a date on, leaving the past as it was
 * ("future").
 */
export function RecurrenceEditor({
  recurrence,
  prefill,
  mode,
  accounts,
  categories,
  today,
  id,
}: {
  recurrence?: Series;
  prefill?: Partial<RecurrenceDetails>;
  mode: "create" | "edit" | "future";
  accounts: readonly PayAccount[];
  categories: readonly { id: string; name: string; icon: LabelIconKey }[];
  today: string;
  id: string;
}) {
  const t = useTranslations("Planning");
  const x = useTranslations("Recurrence");
  const p = useTranslations("Plans");
  const router = useRouter();
  const dialog = useFormDialog();
  const { pending, error, send, create } = useMutation();
  const [requestId] = useState(() => crypto.randomUUID());
  const { values, change, finish } = useFormDraft(
    id,
    recurrenceAnswers(
      { today, accountId: accounts.length === 1 ? accounts[0]!.id : "" },
      recurrence ? { ...recurrence, ...prefill } : prefill,
    ),
  );
  const missing = openParts(values);
  const [part, setPart] = useState<RecurrencePart | null>(
    () => missing[0] ?? "amount",
  );
  const [refused, setRefused] = useState(false);
  const problems = recurrenceProblems(values);
  const wrong = (field: string) => refused && problems.includes(field);
  const income = values.kind === "income";
  const answering = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    answering.current
      ?.querySelector<HTMLElement>(
        "input:not([type=hidden]), button[aria-pressed=true], button",
      )
      ?.focus();
  }, [part]);
  const open = (next: RecurrencePart) => {
    moved.current = true;
    setRefused(false);
    setPart(next);
  };
  const next = missing.find((one) => one !== part);
  const complete = missing.length === 0;

  const save = async (form: HTMLFormElement) => {
    // The sentence leads: what is on the screen first, then the next gap.
    if (part && missing.includes(part)) {
      setRefused(true);
      focusFirstInvalid(form);
      return;
    }
    if (next) return open(next);
    if (problems.length) {
      setRefused(true);
      focusFirstInvalid(form);
      return;
    }
    const details = recurrenceDetailsOf(values, recurrence?.active);
    const url = "/api/planning/recurrences";
    const saved = !recurrence
      ? await create(url, details, requestId)
      : await send(
          `${url}/${recurrence.id}`,
          "PATCH",
          mode === "future"
            ? {
                action: "changeFuture",
                version: recurrence.version,
                from: values.from,
                details,
              }
            : { action: "edit", version: recurrence.version, details },
        );
    if (!saved) return;
    finish();
    if (dialog) dialog.complete(t("saved"));
    else notify(t("saved"));
    router.refresh();
  };
  const submitLabel = !complete
    ? p("continue")
    : t(
        mode === "create"
          ? "createRecurrence"
          : mode === "edit"
            ? "saveChanges"
            : "changeFuture",
      );
  return (
    <OneScreenForm
      legend={recurrence?.name ?? t("newRecurrence")}
      submitLabel={submitLabel}
      pending={pending}
      error={error}
      reviewHref={review}
      onSubmit={(form) => void save(form)}
    >
      {mode === "future" && (
        <ul className={answerLines}>
          <DayLine
            name="from"
            label={t("changeFrom")}
            help={t("changeFromHint")}
            today={today}
            value={values.from}
            onChange={(from) => change({ from })}
          />
        </ul>
      )}
      <RecurrenceSentence
        values={values}
        part={part}
        disabled={pending}
        accounts={accounts}
        open={open}
      />
      <div ref={answering} className="min-w-0 empty:hidden">
        {part === "kind" && (
          <PillLine
            name="kind"
            label={x("kindQuestion")}
            quick={["expense", "income"]}
            options={(["expense", "income"] as const).map((kind) => ({
              value: kind,
              label: x(`kind_${kind}`),
            }))}
            value={values.kind}
            more=""
            onChoose={(kind) => change({ kind })}
          />
        )}
        {part === "name" && (
          <Field
            label={x(income ? "nameQuestion_income" : "nameQuestion")}
            error={wrong("name") && x("nameError")}
          >
            <Input
              maxLength={80}
              autoComplete="off"
              value={values.name}
              onChange={(event) => change({ name: event.target.value })}
            />
          </Field>
        )}
        {part === "cadence" && (
          <CadenceAnswer
            interval={values.interval}
            unit={values.unit as RecurrenceUnit}
            refused={wrong("interval")}
            onChange={change}
          />
        )}
        {part === "startDate" && (
          <Field
            label={x(income ? "startQuestion_income" : "startQuestion")}
            hint={t("startDateHint")}
            error={wrong("startDate") && x("startError")}
          >
            <DateField
              value={values.startDate}
              onChange={(event) => change({ startDate: event.target.value })}
            />
          </Field>
        )}
        {part === "amount" && (
          <div className={twoFields}>
            <Field
              label={t("amount")}
              error={wrong("amount") && x("amountError")}
            >
              <BigMoney
                currency="BRL"
                autoComplete="off"
                value={values.amount}
                onValueChange={(amount) => change({ amount })}
              />
            </Field>
            <PillLine
              name="amountType"
              label={p("theAmount")}
              quick={["fixed", "estimated"]}
              options={[
                { value: "fixed", label: p("alwaysThis") },
                { value: "estimated", label: p("anEstimate") },
              ]}
              value={values.amountType}
              more=""
              onChoose={(amountType) => change({ amountType })}
            />
          </div>
        )}
        {part === "accountId" && (
          <PillLine
            name="accountId"
            label={x(income ? "accountQuestion_income" : "accountQuestion")}
            quick={accounts.slice(0, 3).map((account) => account.id)}
            options={accountOptions(accounts)}
            value={values.accountId}
            more={p("anotherAccount")}
            onChoose={(accountId) => change({ accountId })}
            error={wrong("accountId") && x("accountError")}
          />
        )}
      </div>
      {complete && (
        <ul className={answerLines}>
          {!income && (
            <MenuLine
              name="categoryId"
              label={t("category")}
              options={[
                { value: "", label: t("none") },
                ...categories.map((category) => ({
                  value: category.id,
                  label: category.name,
                  icon: <LabelIcon icon={category.icon} />,
                })),
              ]}
              value={values.categoryId}
              onChoose={(categoryId) => change({ categoryId })}
            />
          )}
          <OptionalDayLine
            name="endDate"
            label={p("endsOn")}
            none={p("noEnd")}
            value={values.endDate}
            onChange={(endDate) => change({ endDate })}
            error={wrong("endDate") && x("endError")}
          />
        </ul>
      )}
      {complete && !problems.length && (
        <FirstDate
          details={recurrenceDetailsOf(values)}
          since={mode === "future" ? values.from : today}
          past={mode !== "create"}
        />
      )}
    </OneScreenForm>
  );
}

/** When it shows up for the first time, and why it is not on its own day. */
function FirstDate({
  details,
  since,
  past,
}: {
  details: RecurrenceDetails;
  since: string;
  /** It already exists: the date is the next one, not the first. */
  past: boolean;
}) {
  const p = useTranslations("Plans");
  const day = useRecordDay();
  const format = useFormatter();
  const first = firstOccurrence(details, since);
  if (!first) return null;
  const date = day(first.effective);
  const which = past ? "next" : "first";
  return (
    <p
      role="status"
      className="flex items-center gap-2.5 rounded-[10px] bg-subtle/60 px-3.5 py-3 text-sm leading-5"
    >
      <StateDot state="plan" />
      <span>
        {first.movedBy === null
          ? p("appears", { which, date })
          : p("appearsMoved", {
              which,
              date,
              day: Number(first.date.slice(8)),
              reason:
                first.movedBy === "weekend"
                  ? format.dateTime(new Date(`${first.date}T12:00:00Z`), {
                      weekday: "long",
                      timeZone: "UTC",
                    })
                  : p("holidayName", { holiday: first.movedBy }),
            })}
      </span>
    </p>
  );
}

/** The usual rhythms in one tap; any other one opens its two fields. */
function CadenceAnswer({
  interval,
  unit,
  refused,
  onChange,
}: {
  interval: string;
  unit: RecurrenceUnit;
  refused: boolean;
  onChange: (patch: { interval?: string; unit?: string }) => void;
}) {
  const t = useTranslations("Planning");
  const x = useTranslations("Recurrence");
  const key = `${interval}-${unit}`;
  const [other, setOther] = useState(!usualCadences.includes(key));
  return (
    <div className="space-y-4">
      <PillLine
        name="cadence"
        label={x("cadenceQuestion")}
        quick={[...usualCadences, "other"]}
        options={[
          ...usualCadences.map((value) => {
            const [count, one] = value.split("-") as [string, RecurrenceUnit];
            return {
              value,
              label: t("every", { unit: one, interval: Number(count) }),
            };
          }),
          { value: "other", label: x("otherCadence") },
        ]}
        value={other ? "other" : key}
        more=""
        onChoose={(value) => {
          setOther(value === "other");
          if (value === "other") return;
          const [count, one] = value.split("-") as [string, string];
          onChange({ interval: count, unit: one });
        }}
      />
      {other && (
        <div className={twoFields}>
          <Field
            label={t("interval")}
            error={refused && x("intervalError", { max: intervalLimit[unit] })}
          >
            <Input
              inputMode="numeric"
              autoComplete="off"
              value={interval}
              onChange={(event) => onChange({ interval: event.target.value })}
            />
          </Field>
          <Field label={t("unit")}>
            <Select
              value={unit}
              onValueChange={(next) => onChange({ unit: next })}
              options={recurrenceUnits.map((one) => ({
                value: one,
                label: t(`unit_${one}`),
              }))}
            />
          </Field>
        </div>
      )}
    </div>
  );
}
