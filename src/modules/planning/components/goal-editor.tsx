"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ActionButton } from "@/components/forms/action-button";
import {
  answerLines,
  DayLine,
  FixedLine,
  InputLine,
  MenuLine,
  OptionalDayLine,
  PillLine,
} from "@/components/forms/answer-lines";
import { BigMoney } from "@/components/forms/big-money";
import { ChoiceGrid } from "@/components/forms/choices";
import { OneScreenForm, twoFields } from "@/components/forms/one-screen-form";
import { StepFrame } from "@/components/forms/step-frame";
import { useFormDraft } from "@/components/forms/use-form-draft";
import { useStepFlow } from "@/components/forms/use-step-flow";
import { GoalTrail } from "@/components/financial/goal-trail";
import {
  AgendaIcon,
  GoalIcon,
  SavingsIcon,
  type IconComponent,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FormDialog } from "@/components/ui/form-dialog";
import { useFormDialog } from "@/components/ui/form-dialog-context";
import { IconTile } from "@/components/ui/icon-tile";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { useSpendingFacts } from "@/lib/entity-selectors";
import { focusFirstInvalid } from "@/lib/focus-first-invalid";
import { notify } from "@/lib/notify";
import {
  accountOptions,
  type PayAccount,
} from "@/modules/cards/components/pay-accounts";
import { LabelIcon } from "@/modules/transactions/components/label-icon";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { useMutation } from "@/modules/transactions/components/mutation";
import type { LabelIconKey } from "@/modules/transactions/domain/label-icon";
import { goalKinds, type Goal, type GoalKind } from "../domain/goal";
import {
  goalAnswers,
  goalDetailsOf,
  goalProblems,
  goalSteps,
  isEmergency,
  movementReading,
  usualDeadlines,
} from "../read-models/goal-answers";
import { GoalAmount } from "./goal-amount";
import { EssentialsStep, GoalFigure } from "./goal-steps";

const kindIcon: Record<GoalKind, IconComponent> = {
  goal: GoalIcon,
  provision: AgendaIcon,
  emergency: SavingsIcon,
};
const review = "/app/planning/goals";
const usualMonths = ["3", "6", "12"];

type GoalRecord = Omit<Goal, "contributions">;
type Answers = ReturnType<typeof goalAnswers>;
interface Lists {
  accounts: readonly PayAccount[];
  categories: readonly { id: string; name: string; icon: LabelIconKey }[];
}

export function GoalEditor({ goal, ...lists }: { goal?: GoalRecord } & Lists) {
  const t = useTranslations("Planning");
  if (!goal) return <GoalCreate {...lists} />;
  const status = (next: "completed" | "archived" | "active", label: string) => (
    <ActionButton
      endpoint={`/api/planning/goals/${goal.id}`}
      body={{ action: "setStatus", version: goal.version, status: next }}
      label={label}
      variant="text"
      reviewHref={review}
    />
  );
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <FormDialog
        title={`${t("edit")}: ${goal.name}`}
        triggerLabel={t("edit")}
        triggerVariant="soft"
        triggerSize="sm"
        triggerIcon="none"
      >
        <GoalEdit goal={goal} {...lists} />
      </FormDialog>
      {goal.status === "active" ? (
        <>
          {status("completed", t("complete"))}
          {status("archived", t("archive"))}
        </>
      ) : (
        status("active", t("reopen"))
      )}
    </div>
  );
}

function useSaved() {
  const t = useTranslations("Planning");
  const router = useRouter();
  const dialog = useFormDialog();
  return () => {
    if (dialog) dialog.complete(t("saved"));
    else notify(t("saved"));
    router.refresh();
  };
}

/** An emergency reserve needs no name of its own. */
function useGoalDetails() {
  const t = useTranslations("Planning");
  return (answers: Answers) =>
    goalDetailsOf(answers, isEmergency(answers) ? t("kind_emergency") : "");
}

/** What the money is for, and then how much and until when, in one screen. */
function GoalCreate(lists: Lists) {
  const t = useTranslations("Planning");
  const x = useTranslations("GoalFlow");
  const steps = useTranslations("Steps");
  const saved = useSaved();
  const detailsOf = useGoalDetails();
  const { pending, error, create } = useMutation();
  const [refused, setRefused] = useState(false);
  const flow = useStepFlow<Answers>({
    name: "goal",
    steps: goalSteps,
    initial: goalAnswers(),
    counted: true,
    footer: true,
  });
  const answers = flow.values;
  if (flow.step === "kind")
    return (
      <StepFrame flow={flow} title={x("kindQuestion")} help={t("goalKindHint")}>
        <ChoiceGrid
          label={x("kindQuestion")}
          value={answers.kind}
          choices={goalKinds.map((kind) => ({
            value: kind,
            label: x(`kind_${kind}`),
            note: x(`kindNote_${kind}`),
            mark: <IconTile size="sm" icon={kindIcon[kind]} />,
          }))}
          onChoose={(kind) => {
            setRefused(false);
            flow.answer({
              kind,
              // A bill needs its due date even when the goal before had none.
              ...(kind !== answers.kind && { deadline: "" }),
            });
          }}
        />
      </StepFrame>
    );
  const kind = answers.kind as GoalKind;
  const details = detailsOf(answers);
  return (
    <StepFrame
      flow={flow}
      title={x(`kind_${kind}`)}
      note={x(`kindNote_${kind}`)}
      mark={<IconTile size="sm" icon={kindIcon[kind]} />}
    >
      <OneScreenForm
        legend={t("newGoal")}
        submitLabel={t("createGoal")}
        pending={pending}
        error={error}
        reviewHref={review}
        secondary={
          <Button variant="soft" disabled={pending} onClick={() => flow.back()}>
            {steps("backShort")}
          </Button>
        }
        onSubmit={async (form) => {
          if (goalProblems(details).length) {
            setRefused(true);
            focusFirstInvalid(form);
            return;
          }
          if (!(await create("/api/planning/goals", details, flow.requestId)))
            return;
          flow.finish();
          saved();
        }}
      >
        <GoalFields
          answers={answers}
          problems={refused ? goalProblems(details) : []}
          change={flow.change}
          {...lists}
        />
      </OneScreenForm>
    </StepFrame>
  );
}

function GoalEdit({ goal, ...lists }: { goal: GoalRecord } & Lists) {
  const t = useTranslations("Planning");
  const saved = useSaved();
  const detailsOf = useGoalDetails();
  const { pending, error, send } = useMutation();
  const [refused, setRefused] = useState(false);
  const { values, change, finish } = useFormDraft<Answers>(
    `goal-${goal.id}`,
    goalAnswers(goal),
  );
  const details = detailsOf(values);
  return (
    <OneScreenForm
      legend={`${t("edit")}: ${goal.name}`}
      submitLabel={t("saveChanges")}
      pending={pending}
      error={error}
      reviewHref={review}
      onSubmit={async (form) => {
        if (goalProblems(details).length) {
          setRefused(true);
          focusFirstInvalid(form);
          return;
        }
        const done = await send(`/api/planning/goals/${goal.id}`, "PATCH", {
          action: "edit",
          version: goal.version,
          details,
        });
        if (!done) return;
        finish();
        saved();
      }}
    >
      <GoalFields
        kinds
        answers={values}
        problems={refused ? goalProblems(details) : []}
        change={change}
        {...lists}
      />
    </OneScreenForm>
  );
}

/** Everything a goal says about itself; what it is for decides which questions there are. */
function GoalFields({
  answers,
  problems,
  change,
  kinds = false,
  accounts,
  categories,
}: {
  answers: Answers;
  problems: readonly string[];
  change: (patch: Partial<Answers>) => void;
  /** What it is for can still change. */
  kinds?: boolean;
} & Lists) {
  const t = useTranslations("Planning");
  const x = useTranslations("GoalFlow");
  const p = useTranslations("Plans");
  const { entries, today } = useSpendingFacts();
  const wrong = (field: string) => problems.includes(field);
  const emergency = isEmergency(answers);
  const [typing, setTyping] = useState(
    !!answers.emergencyMonths && !usualMonths.includes(answers.emergencyMonths),
  );
  const name = (
    <Field label={t("name")} error={wrong("name") && x("nameError")}>
      <Input
        maxLength={80}
        autoComplete="off"
        placeholder={emergency ? t("kind_emergency") : undefined}
        value={answers.name}
        onChange={(event) => change({ name: event.target.value })}
      />
    </Field>
  );
  return (
    <>
      {emergency ? (
        <>
          {name}
          <PillLine
            name="emergencyMonths"
            label={x("monthsQuestion")}
            quick={[...usualMonths, "other"]}
            options={[
              ...usualMonths.map((months) => ({
                value: months,
                label: x("months", { count: Number(months) }),
              })),
              { value: "other", label: x("otherMonths") },
            ]}
            value={typing ? "other" : answers.emergencyMonths}
            more=""
            onChoose={(months) => {
              setTyping(months === "other");
              change({ emergencyMonths: months === "other" ? "" : months });
            }}
            error={!typing && wrong("emergencyMonths") && x("monthsError")}
          />
          {typing && (
            <Field
              label={t("emergencyMonths")}
              error={wrong("emergencyMonths") && x("monthsError")}
            >
              <Input
                inputMode="numeric"
                autoComplete="off"
                value={answers.emergencyMonths}
                onChange={(event) =>
                  change({ emergencyMonths: event.target.value })
                }
              />
            </Field>
          )}
          <div>
            <p className="mb-2 text-sm leading-5 font-semibold">
              {x("essentialsQuestion")}
            </p>
            <EssentialsStep
              values={answers}
              categories={[...categories]}
              entries={entries}
              today={today}
              refused={
                wrong("essentialCategoryIds") || wrong("essentialMonthly")
              }
              onChange={(patch) => change(patch as Partial<Answers>)}
            />
          </div>
        </>
      ) : (
        <div className={twoFields}>
          <Field
            label={p("howMuchNeeded")}
            error={wrong("target") && x("amountError")}
          >
            <BigMoney
              currency="BRL"
              autoComplete="off"
              value={answers.target}
              onValueChange={(target) => change({ target })}
            />
          </Field>
          {name}
        </div>
      )}
      <ul className={answerLines}>
        {kinds && (
          <MenuLine
            name="kind"
            label={t("goalKind")}
            help={t("goalKindHint")}
            options={goalKinds.map((kind) => ({
              value: kind,
              label: t(`kind_${kind}`),
            }))}
            value={answers.kind}
            onChoose={(kind) => change({ kind })}
          />
        )}
        <OptionalDayLine
          name="deadline"
          label={p(answers.kind === "provision" ? "dueWhen" : "untilWhen")}
          none={answers.kind === "provision" ? undefined : x("noDeadline")}
          usual={usualDeadlines(today).map(({ months, date }) => ({
            value: date,
            label: x("inMonths", { count: months }),
          }))}
          value={answers.deadline}
          onChange={(deadline) => change({ deadline })}
          error={wrong("deadline") && x("deadlineError")}
        />
        <MenuLine
          name="accountId"
          label={p("staysIn")}
          help={t("reserveAccountHint")}
          options={[
            { value: "", label: t("none") },
            ...accountOptions(accounts),
          ]}
          value={answers.accountId}
          onChoose={(accountId) => change({ accountId })}
        />
        {answers.kind === "provision" && (
          <MenuLine
            name="categoryId"
            label={t("category")}
            help={t("provisionCategory")}
            options={[
              { value: "", label: t("none") },
              ...categories.map((category) => ({
                value: category.id,
                label: category.name,
                icon: <LabelIcon icon={category.icon} />,
              })),
            ]}
            value={answers.categoryId}
            onChoose={(categoryId) => change({ categoryId })}
          />
        )}
        <MenuLine
          name="priority"
          label={t("priority")}
          options={(["1", "2", "3"] as const).map((value) => ({
            value,
            label: t(`priority_${value}`),
          }))}
          value={answers.priority}
          onChoose={(priority) => change({ priority })}
        />
      </ul>
      {!kinds && !emergency && (
        <GoalFigure values={answers} entries={entries} today={today} />
      )}
    </>
  );
}

/** The next step of a goal: money set aside for it, or taken back. */
export function GoalContribution({
  goal,
  progress,
  account,
  today,
}: {
  goal: GoalRecord;
  progress: {
    reserved: string;
    target: string | null;
    percent: number | null;
    monthlyNeeded: string | null;
  };
  /** Where the money stays, with what it has without a goal. */
  account: (PayAccount & { free: string | null }) | null;
  today: string;
}) {
  const t = useTranslations("Planning");
  return (
    <FormDialog
      title={goal.name}
      triggerLabel={t("contributeShort")}
      triggerVariant="soft"
      triggerSize="sm"
      triggerIcon="none"
    >
      <ContributionForm
        goal={goal}
        progress={progress}
        account={account}
        today={today}
      />
    </FormDialog>
  );
}

function ContributionForm({
  goal,
  progress,
  account,
  today,
}: Parameters<typeof GoalContribution>[0]) {
  const t = useTranslations("Planning");
  const p = useTranslations("Plans");
  const cards = useTranslations("Cards");
  const saved = useSaved();
  const { pending, error, send } = useMutation();
  const [requestId] = useState(() => crypto.randomUUID());
  const [mode, setMode] = useState<"reserve" | "take">("reserve");
  const [value, setValue] = useState("");
  const [date, setDate] = useState(today);
  const [note, setNote] = useState("");
  const [refused, setRefused] = useState(false);
  const reading = movementReading(value, mode, progress, account?.free ?? null);
  const monthly =
    progress.monthlyNeeded && /[1-9]/.test(progress.monthlyNeeded)
      ? progress.monthlyNeeded
      : null;
  const problem = reading.short
    ? p.rich("shortAccount", {
        amount: () => <MoneyValue value={account!.free} />,
      })
    : reading.beyond
      ? p.rich("beyondGoal", {
          amount: () => <MoneyValue value={progress.reserved} />,
        })
      : refused && !reading.signed
        ? cards("amountError")
        : undefined;
  return (
    <OneScreenForm
      legend={goal.name}
      submitLabel={p(mode)}
      pending={pending}
      error={error}
      reviewHref={review}
      onSubmit={async (form) => {
        if (!reading.signed || reading.short || reading.beyond || !date) {
          setRefused(true);
          focusFirstInvalid(form);
          return;
        }
        const done = await send(`/api/planning/goals/${goal.id}`, "PATCH", {
          action: "contribute",
          version: goal.version,
          requestId,
          date,
          amount: reading.signed,
          note: note.trim(),
        });
        if (done) saved();
      }}
    >
      <SegmentedControl
        name="mode"
        aria-label={t("contributeShort")}
        fill
        options={[
          { value: "reserve", label: p("reserve") },
          { value: "take", label: p("take") },
        ]}
        value={mode}
        onValueChange={setMode}
      />
      <Field label={p("howMuch")} error={problem}>
        <BigMoney
          currency="BRL"
          autoComplete="off"
          value={value}
          onValueChange={setValue}
        />
      </Field>
      {mode === "reserve" && monthly && (
        <Button
          variant="soft"
          size="sm"
          className="w-fit"
          onClick={() => setValue(monthly)}
        >
          {p("useMonthly")}
        </Button>
      )}
      <ul className={answerLines}>
        {account && (
          <FixedLine label={p("inAccount")}>
            {accountOptions([account])[0]!.icon}
            <span className="truncate" title={account.nickname}>
              {account.nickname}
            </span>
          </FixedLine>
        )}
        <DayLine
          name="date"
          label={t("date")}
          today={today}
          value={date}
          onChange={setDate}
          error={refused && !date && cards("dateError")}
        />
        <InputLine
          label={p("note")}
          placeholder={p("optional")}
          maxLength={200}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </ul>
      {reading.percent !== null && !reading.beyond && (
        <div role="status">
          <GoalTrail
            // A refused value goes nowhere: the trail stays where the goal is.
            percent={reading.short ? (progress.percent ?? 0) : reading.percent}
            label={t("goalProgress", { name: goal.name })}
          />
          <p className="mt-2 text-sm leading-5 text-muted-foreground">
            {reading.short ? (
              <GoalAmount
                reserved={progress.reserved}
                target={progress.target}
              />
            ) : (
              p.rich("goesTo", {
                amount: () => (
                  <MoneyValue
                    value={reading.after}
                    className="font-semibold text-foreground"
                  />
                ),
                target: () => <MoneyValue value={progress.target} />,
              })
            )}
          </p>
        </div>
      )}
      <p className="text-[13px] leading-[1.125rem] text-muted-foreground">
        {p("onlyMarks")}
      </p>
    </OneScreenForm>
  );
}
