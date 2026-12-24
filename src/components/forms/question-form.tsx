"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { PencilLine } from "lucide-react";
import { DatePanel } from "@/components/ui/calendar-panel";
import { Button } from "@/components/ui/button";
import { Disclosure } from "@/components/ui/disclosure";
import { Field as FormField, FieldError } from "@/components/ui/field";
import { useFormDialog } from "@/components/ui/form-dialog-context";
import { HelpPopover } from "@/components/ui/help-popover";
import { focusFirstInvalid } from "@/lib/focus-first-invalid";
import { notify } from "@/lib/notify";
import { useHydrated } from "@/lib/use-hydrated";
import {
  reviewStep,
  visibleSteps,
  type Step,
} from "@/modules/flows/domain/step-flow";
import {
  MutationError,
  useMutation,
  type MutationFailure,
} from "@/modules/transactions/components/mutation";
import { BigMoney } from "./big-money";
import { ChoiceGrid } from "./choices";
import { DataLines, LineText, type SettleLines } from "./data-lines";
import { isAsked, isPresent, useDataLines, type Datum } from "./datum";
import { FieldControl, LabelIn } from "./field-control";
import {
  fieldIsInvalid,
  visibleFields,
  type Field,
  type Values,
} from "./fields";
import { StepForm, StepFrame } from "./step-frame";
import { useStepFlow } from "./use-step-flow";

/** Which data are asked, and in which order, for any answers: `data` always lists all of them. */
const stepsOf = (
  data: (values: Values) => readonly Datum[],
  initial: Values,
): Step<Values>[] =>
  data(initial).map(({ id, clears }) => ({
    id,
    clears,
    when: (values) => {
      const datum = data(values).find((item) => item.id === id);
      return !!datum && isAsked(datum, values);
    },
  }));

/**
 * A form that asks one thing at a time. Each answer becomes a line, the next question depends on
 * it, and what has a usual value waits closed under "Ajustar" in the review.
 */
export function QuestionForm({
  name,
  initial,
  data,
  summary,
  endpoint,
  build,
  problems,
  message,
  failure,
  submitLabel,
  savedLabel,
  reviewHref,
  redirectTo,
  onSaved,
  lead,
  method = "POST",
  answered: startsAnswered = false,
}: {
  /** Which draft this is. */
  name: string;
  initial: Values;
  /** Every datum, in order, for the answers so far. */
  data: (values: Values) => readonly Datum[];
  /** What the answers lead to, above the save button. */
  summary?: (values: Values) => ReactNode;
  endpoint: string | ((values: Values) => string);
  /** Maps the answers to the request body. `requestId` is stable across retries. */
  build: (values: Values, requestId: string) => unknown;
  /** Names of the answers the contract would refuse. */
  problems: (values: Values) => readonly string[];
  /** What is wrong with an answer, when there is something better to say than "check this". */
  message?: (field: string, values: Values) => string | undefined;
  /** Replaces the generic failure text when the form knows what this failure means. */
  failure?: (failure: MutationFailure, values: Values) => string | null;
  submitLabel: string;
  savedLabel: string | ((result: unknown) => string);
  reviewHref: string;
  redirectTo?: (result: unknown) => string;
  /** Where there is no dialog to close: the owner reacts instead. */
  onSaved?: () => void;
  /** Takes the place of the lines of answers, such as a sentence being written. */
  lead?: (answers: {
    values: Values;
    /** The question on the screen, or the review. */
    step: string;
    pending: boolean;
    open: (id: string) => void;
  }) => ReactNode;
  /** "PATCH" when the answers change something that exists. */
  method?: "POST" | "PATCH";
  /** Every question already has an answer: starts at the review. */
  answered?: boolean;
}) {
  const t = useTranslations("Steps");
  const id = useId();
  const router = useRouter();
  const dialog = useFormDialog();
  const ready = useHydrated();
  const { pending, error, create, send } = useMutation();
  const steps = stepsOf(data, initial);
  const flow = useStepFlow<Values>({
    name,
    steps,
    initial,
    answered: startsAnswered,
  });
  const reading = useDataLines();
  const [refused, setRefused] = useState<readonly string[]>([]);
  // What is being typed in a line: its fields may depend on it.
  const [draft, setDraft] = useState<Values | null>(null);
  const { values, step } = flow;
  const reviewing = step === reviewStep;
  const all = data(values);
  const answered = visibleSteps(steps, values).filter(
    (item) => item.id !== step && flow.done.includes(item.id),
  );
  const adjustable = all
    .filter(
      (datum) =>
        isPresent(datum, values) && !datum.known && !isAsked(datum, values),
    )
    .map(({ id }) => id);
  const question = reviewing ? null : all.find((datum) => datum.id === step)!;
  const lines = useRef<SettleLines>(null);
  const explain = (field: string, candidate: Values) =>
    message?.(field, candidate) ?? t("checkField");
  const save = async () => {
    // A line still open is part of what is being saved.
    const settled = lines.current ? lines.current.settle() : values;
    if (!settled) return;
    const wrong = problems(settled);
    setRefused(wrong);
    if (wrong.length) {
      // Said beside the datum: its question comes back when it is not a line of this screen.
      const asked = answered.find(({ id: step }) => {
        const datum = all.find(({ id }) => id === step)!;
        return (
          step === wrong[0] ||
          datum.fields.some(({ name }) => name === wrong[0])
        );
      });
      if (asked) flow.open(asked.id);
      return;
    }
    const url = typeof endpoint === "string" ? endpoint : endpoint(settled);
    const body = build(settled, flow.requestId);
    const result = await (method === "PATCH"
      ? send(url, method, body)
      : create(url, body, flow.requestId));
    if (!result) return;
    flow.finish();
    const said =
      typeof savedLabel === "string" ? savedLabel : savedLabel(result);
    if (onSaved) onSaved();
    else if (dialog) dialog.complete(said);
    else notify(said);
    if (redirectTo) (dialog?.leave ?? router.push)(redirectTo(result));
    router.refresh();
  };
  return (
    <StepFrame
      flow={flow}
      title={question?.question ?? t("review")}
      help={question?.help}
      growing
      lead={
        lead ? (
          lead({ values, step, pending, open: flow.open })
        ) : answered.length > 0 ? (
          <ul aria-label={t("answers")} className="-mx-2 mb-4">
            {answered.map((item) => {
              const datum = all.find(({ id }) => id === item.id)!;
              return (
                <li key={item.id} className="motion-rise">
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => flow.open(item.id)}
                    className="flex min-h-11 w-full items-center gap-3 rounded-lg px-2 py-1.5 text-start transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed"
                  >
                    <LineText label={reading.label(datum)}>
                      {reading.show(datum, values) ?? (
                        <span className="font-normal text-muted-foreground">
                          {t("skipped")}
                        </span>
                      )}
                    </LineText>{" "}
                    <span className="sr-only">{t("change")}</span>
                    <PencilLine
                      aria-hidden="true"
                      className="size-4 shrink-0 text-primary"
                    />
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null
      }
    >
      <fieldset disabled={!ready} className="contents">
        {question ? (
          <Answer
            key={step}
            id={id}
            datum={question}
            values={values}
            problems={problems}
            message={explain}
            initiallyRefused={refused}
            answered={flow.done.includes(step)}
            onChange={flow.change}
            onAnswer={(patch) => {
              setRefused([]);
              flow.answer(
                patch,
                Object.keys(patch).some((key) => patch[key] !== values[key]),
              );
            }}
          />
        ) : (
          <>
            {summary?.(values)}
            <Disclosure summary={t("adjust")}>
              <DataLines
                ref={lines}
                id={name}
                lines={reading.lines(
                  (draft ? data(draft) : all).filter(({ id }) =>
                    adjustable.includes(id),
                  ),
                  values,
                )}
                values={values}
                problems={problems}
                message={explain}
                pending={pending}
                onDraft={setDraft}
                onSave={(candidate) => {
                  setRefused([]);
                  flow.change(candidate);
                  return true;
                }}
              />
            </Disclosure>
            <div className="mt-4 space-y-3">
              {refused.length > 0 && (
                <p role="alert" className="text-[13px] leading-5 text-danger">
                  {explain(refused[0]!, values)}
                </p>
              )}
              <MutationError
                error={error}
                reviewHref={reviewHref}
                message={error ? failure?.(error, values) : null}
              />
              <div className="flex justify-end">
                <Button
                  disabled={pending}
                  aria-busy={pending}
                  onClick={() => void save()}
                >
                  {pending ? t("saving") : submitLabel}
                </Button>
              </div>
            </div>
          </>
        )}
      </fieldset>
    </StepFrame>
  );
}

/** The days of a month on the page; one tap answers. */
export function DateChoice({
  value,
  onChoose,
}: {
  value: string;
  onChoose: (date: string) => void;
}) {
  const id = useId();
  return (
    <div className="max-w-88 rounded-xl border border-divider">
      <DatePanel
        inline
        value={value}
        clearable={false}
        headingId={`${id}-month`}
        onSelect={onChoose}
        onClear={() => undefined}
        onClose={() => undefined}
      />
    </div>
  );
}

const taps = (field: Field | undefined) =>
  field?.type === "select" && !field.segmented;

function Answer({
  id,
  datum,
  values,
  problems,
  message,
  initiallyRefused,
  answered,
  onChange,
  onAnswer,
}: {
  id: string;
  datum: Datum;
  values: Values;
  problems: (values: Values) => readonly string[];
  message: (field: string, values: Values) => string;
  /** What saving refused, when that is why the question is open again. */
  initiallyRefused: readonly string[];
  /** Before that, an empty value is not a choice made: "none" and "all" are values too. */
  answered: boolean;
  onChange: (patch: Partial<Values>) => void;
  onAnswer: (patch: Partial<Values>) => void;
}) {
  const t = useTranslations("Steps");
  const { suggestion = "", content } = datum;
  const fields = visibleFields(datum.fields, values);
  const [first] = fields;
  const value = first ? String(values[first.name] ?? "") : "";
  // The one the step is about, after the modes that decide which field it is.
  const main = fields.find((field) => !isMode(field));
  const written = main ? String(values[main.name] ?? "") : "";
  const [typed, setTyped] = useState<string | null>(null);
  const [refused, setRefused] = useState(initiallyRefused);
  const alone = fields.length === 1 ? first : undefined;
  if (!content && alone?.type === "select" && taps(alone))
    return (
      <ChoiceGrid
        label={datum.question!}
        value={answered || value ? value : undefined}
        choices={
          datum.choices ??
          alone.options.map(({ value, label, icon }) => ({
            value,
            label,
            mark: icon,
          }))
        }
        onChoose={(chosen) => onAnswer({ [alone.name]: chosen })}
      />
    );
  if (!content && alone?.type === "date")
    return (
      <>
        <DateChoice
          value={value}
          onChoose={(date) => onAnswer({ [alone.name]: date })}
        />
        {refused.includes(alone.name) && (
          <FieldError>{message(alone.name, values)}</FieldError>
        )}
        {datum.extra?.(values, false)}
      </>
    );
  // The suggestion is not an answer: it keeps following what it came from.
  const shown = (field: Field) =>
    suggestion && field === main
      ? (typed ?? (written || suggestion))
      : values[field.name];
  const type = (field: Field, next: string | boolean) => {
    if (!suggestion || field !== main || typeof next !== "string")
      return onChange({ [field.name]: next });
    setTyped(next);
    onChange({ [field.name]: next.trim() === suggestion ? "" : next });
  };
  const skippable = !!alone?.optional && !String(shown(alone) ?? "").trim();
  const wrong = () => {
    const names = datum.fields.map(({ name }) => name);
    const declined = problems(values);
    return [
      ...fields
        .filter(
          (field) =>
            fieldIsInvalid(field, shown(field)) ||
            declined.includes(field.name),
        )
        .map(({ name }) => name),
      ...declined.filter(
        (name) =>
          names.includes(name) && !fields.some((field) => field.name === name),
      ),
      ...(content && declined.includes(datum.id) ? [datum.id] : []),
    ];
  };
  if (content && datum.tapped)
    return (
      <div id={id} className="space-y-4">
        {content({ refused, change: onChange, choose: onAnswer })}
      </div>
    );
  return (
    <StepForm
      action={t(skippable ? "skip" : "continue")}
      quiet={skippable}
      onSubmit={() => {
        const names = wrong();
        setRefused(names);
        if (names.length)
          focusFirstInvalid(document.getElementById(id)!.closest("form")!);
        else onAnswer({});
      }}
    >
      <div id={id} className="space-y-4">
        {content
          ? content({ refused, change: onChange, choose: onAnswer })
          : fields.map((field) =>
              alone?.type === "money" ? (
                <FormField
                  key={field.name}
                  id={`${id}-${field.name}`}
                  label={
                    <LabelIn currency={alone.currency}>{field.label}</LabelIn>
                  }
                  help={
                    field.hint && (
                      <HelpPopover label={field.label}>
                        {field.hint}
                      </HelpPopover>
                    )
                  }
                  error={
                    refused.includes(field.name) && message(field.name, values)
                  }
                >
                  <BigMoney
                    currency={alone.currency ?? "BRL"}
                    value={String(shown(field) ?? "")}
                    onValueChange={(next) => type(field, next)}
                    autoComplete="off"
                  />
                </FormField>
              ) : (
                <FieldControl
                  key={field.name}
                  id={`${id}-${field.name}`}
                  field={field}
                  value={shown(field)}
                  onChange={(next) => type(field, next)}
                  error={
                    refused.includes(field.name) && message(field.name, values)
                  }
                  focus={field === main}
                />
              ),
            )}
        {datum.extra?.(values, false)}
      </div>
    </StepForm>
  );
}
/** A mode only changes the field after it, so the step does not start on it. */
const isMode = (field: Field) => field.type === "select";
