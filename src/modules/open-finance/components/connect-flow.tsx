"use client";

import { useLayoutEffect, type ReactNode } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { StateDot, type DotState } from "@/components/financial/state-dot";
import { Sum } from "@/components/financial/sum";
import { ChoiceGrid, ChoiceSearch, DayGrid } from "@/components/forms/choices";
import { StepFrame } from "@/components/forms/step-frame";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { useFormDialog } from "@/components/ui/form-dialog-context";
import { Notice } from "@/components/ui/notice";
import { PasteInput } from "@/components/ui/paste-input";
import { useRecordDay } from "@/lib/use-day-month";
import { cn } from "@/lib/utils";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { bankName } from "../connection-texts";
import {
  banksToAdd,
  type ImportAnswers,
  type ImportQuestion,
} from "../read-models/connect-flow";
import type {
  ConnectionsView,
  ConnectionView,
} from "../read-models/connections";
import {
  issueReasons,
  useConnectFlow,
  type ChosenBank,
} from "../use-connect-flow";
import { useImportQuestion } from "../use-import-question";
import { useFinanceRequest } from "./connection-requests";
import { BankMark } from "./connection-words";
import { PluggyLink } from "./pluggy-link";

const lead = "-mt-2 mb-4 text-[15px] leading-6 text-muted-foreground";
const facts =
  "rounded-lg bg-subtle/60 px-3.5 py-3 text-[15px] leading-[1.35rem]";

/** The steps of `useConnectFlow` in a dialog. */
export function ConnectFlow({
  view,
  connection,
  bank: chosen,
  start,
  onChanged,
}: {
  view: ConnectionsView;
  connection?: ConnectionView;
  bank?: ChosenBank;
  start: "bank" | "id" | "read";
  onChanged: () => Promise<unknown>;
}) {
  const t = useTranslations("Connections");
  const locale = useLocale();
  const recordDay = useRecordDay();
  const dialog = useFormDialog();
  const flow = useConnectFlow({
    connection,
    bank: chosen,
    start,
    request: useFinanceRequest(),
    onChanged,
    onBusy: dialog?.setPending,
  });
  const { step, direction, depth, back, busy, error, bank, name } = flow;
  const setFlow = dialog?.setFlow;
  useLayoutEffect(() => {
    setFlow?.({ depth, back });
  }, [setFlow, depth, back]);
  useLayoutEffect(() => () => setFlow?.(null), [setFlow]);

  const frame = (key: string = step) => ({
    step: key,
    direction,
    depth,
    resumed: false,
    back,
    restart: () => {},
  });
  const mark = <BankMark catalogId={bank.catalogId} />;
  const messages = error && (
    <Notice tone="danger" role="alert" className="mb-4">
      {error}
    </Notice>
  );

  if (step === "bank") {
    const shown = banksToAdd(view, flow.typed);
    const typed = flow.typed.trim();
    const choose = (id: string) => {
      const known = shown.find((item) => item.id === id);
      flow.choose({ catalogId: known?.id ?? null, name: known?.name ?? typed });
    };
    const choices = shown.length
      ? shown.map((item) => ({
          value: item.id,
          label: bankName({ catalogId: item.id, name: item.name }),
          mark: <BankMark catalogId={item.id} />,
        }))
      : [
          {
            value: "",
            label: t("useTyped", { name: typed }),
            note: t("useTypedNote"),
          },
        ];
    return (
      <StepFrame flow={frame()} title={t("whichBank")}>
        <p className={lead}>{t("whichBankNote")}</p>
        <ChoiceSearch
          label={t("searchBank")}
          query={flow.typed}
          onQuery={flow.setTyped}
          only={choices.length === 1 ? choices[0] : undefined}
          onChoose={choose}
          status={null}
        >
          <ChoiceGrid
            label={t("whichBank")}
            choices={choices}
            searchable={false}
            paired={shown.length > 0}
            onChoose={choose}
          />
        </ChoiceSearch>
        <p className="mt-4 text-[15px] leading-6 text-muted-foreground">
          {t.rich("notFoundImport", { link: importLink })}
        </p>
      </StepFrame>
    );
  }

  if (step === "id")
    return (
      <StepFrame
        flow={frame()}
        title={t(
          connection && connection.status !== "revoked" ? "newId" : "pasteId",
        )}
        note={name}
        mark={mark}
        large
      >
        <p className="mb-4 text-[15px] leading-6 text-muted-foreground">
          {t("pasteIdNote")}
        </p>
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            flow.submitItem();
          }}
        >
          <fieldset disabled={busy} className="grid min-w-0 gap-4">
            <Field label={t("itemId")}>
              <PasteInput
                label={t("itemId")}
                value={flow.itemId}
                onValue={flow.setItemId}
                invalid={!!error}
                required
              />
            </Field>
            {error && (
              <Notice tone="danger" role="alert">
                {error}
              </Notice>
            )}
            <div className="grid gap-2.5">
              <Button
                type="submit"
                disabled={!flow.itemId.trim() || busy}
                aria-busy={busy}
              >
                {t(busy ? "checking" : "bringData")}
              </Button>
              <PluggyLink />
            </div>
          </fieldset>
        </form>
      </StepFrame>
    );

  if (step === "read")
    return (
      <StepFrame flow={frame()} title={t("bringing")}>
        {messages}
        <p role="status" className={lead}>
          {busy ? t("fewSeconds") : ""}
        </p>
        <Progress
          items={[
            { state: "done", title: t("stepChecked"), note: name },
            {
              state: error ? "late" : "today",
              title: t("stepReading"),
              note: t("stepReadingNote"),
            },
            {
              state: "plan",
              title: t("stepReady"),
              note: t("stepReadyNote"),
            },
          ]}
        />
        {error && (
          <div className="mt-5 grid gap-2.5">
            <Button onClick={flow.retry}>{t("tryAgain")}</Button>
            {flow.atPluggy && <PluggyLink />}
          </div>
        )}
      </StepFrame>
    );

  const { question } = flow;
  if (question)
    // One frame for every step: it is what moves the focus to each question.
    return (
      <StepFrame
        flow={frame(question.key)}
        title={
          question.type === "known"
            ? t(`alreadyHere_${question.resource.kind}`)
            : t("cardDays")
        }
      >
        {messages}
        <Question
          key={question.key}
          question={question}
          answers={flow.answers}
          catalogId={bank.catalogId}
          last={flow.lastQuestion}
          onAnswer={flow.answer}
        />
      </StepFrame>
    );

  const { result, arrival, issues } = flow;
  if (step === "nothing" || !arrival || !result)
    return (
      <StepFrame
        flow={frame()}
        title={t("nothingYet")}
        note={name}
        mark={mark}
        large
      >
        <Notice>{t("awaitingResources")}</Notice>
        <Finish label={t("finish")} />
      </StepFrame>
    );

  if (step === "leftOut")
    return (
      <StepFrame flow={frame()} title={t("leftOutTitle")}>
        <p className={lead}>{t("issuesNotice")}</p>
        <ul className="divide-y divide-divider">
          {issues.map((issue, index) => (
            <li
              key={`${issue.resourceId}:${issue.externalId}:${index}`}
              className="py-2.5"
            >
              <p className="text-[15px] leading-5 font-medium [overflow-wrap:anywhere]">
                {issue.description || t("issueDescription")}
              </p>
              <p className="text-[13px] leading-5 text-muted-foreground">
                {/^\d{4}-\d{2}-\d{2}$/u.test(issue.date)
                  ? recordDay(issue.date)
                  : t("dateUnknown")}
                {". "}
                {t(issueReasons[issue.reason])}
              </p>
            </li>
          ))}
        </ul>
      </StepFrame>
    );

  const lines = arrival.lines.map(({ kind, count, value }, index) => ({
    key: kind,
    sign:
      kind === "card"
        ? ("minus" as const)
        : index > 0
          ? ("plus" as const)
          : undefined,
    label: t(kind === "card" ? "cardsOwed" : `count_${kind}`, { count }),
    value: <MoneyValue value={value} />,
  }));
  return (
    <StepFrame
      flow={frame()}
      title={t(result.failed ? "connectedInPart" : "connected")}
      note={name}
      mark={mark}
      large
    >
      {result.failed > 0 && (
        <Notice tone="danger" role="alert" className="mb-4">
          {result.failedNames?.length
            ? t("failedNotice", {
                names: new Intl.ListFormat(locale).format(result.failedNames),
              })
            : t("failedNoticeUnnamed")}
        </Notice>
      )}
      {arrival.total === null ? (
        // The bank left a value out: what came is named, and nothing is added up.
        <ul className="text-[15px] leading-8">
          {lines.map(({ key, label }) => (
            <li key={key}>{label}</li>
          ))}
        </ul>
      ) : (
        <Sum
          lines={lines}
          total={{
            label: t("inThisBank"),
            value: <MoneyValue value={arrival.total} tone="auto" />,
          }}
        />
      )}
      {arrival.entries > 0 && (
        <p className={cn("mt-4", facts)}>
          {t("entriesSince", {
            count: arrival.entries,
            day: arrival.since ? recordDay(arrival.since) : "",
            dated: arrival.since ? "yes" : "no",
          })}
        </p>
      )}
      {issues.length > 0 && (
        <Button variant="text" className="mt-2" onClick={flow.showLeftOut}>
          {t("reviewLeftOut", { count: issues.length })}
        </Button>
      )}
      <Finish label={t("finish")}>
        {!connection && (
          <Button variant="outline" onClick={flow.another}>
            {t("addAnother")}
          </Button>
        )}
      </Finish>
    </StepFrame>
  );
}

const importLink = (chunks: ReactNode) => (
  <Link
    href="/app/imports/new"
    className="font-semibold text-primary hover:underline"
  >
    {chunks}
  </Link>
);

function Finish({ label, children }: { label: string; children?: ReactNode }) {
  const dialog = useFormDialog();
  return (
    <div className="action-row mt-5 flex flex-wrap justify-end gap-2">
      {children}
      <Button onClick={() => dialog?.close()}>{label}</Button>
    </div>
  );
}

/** Where the data is on its way here, on the same line as the trail. */
function Progress({
  items,
}: {
  items: readonly { state: DotState; title: string; note: string }[];
}) {
  return (
    <ol>
      {items.map(({ state, title, note }, index) => (
        <li key={title} className="relative flex gap-4 pb-6 last:pb-0">
          {index < items.length - 1 && (
            <span
              aria-hidden="true"
              className={cn(
                "absolute start-[5px] top-3 -bottom-1 w-0.5",
                state === "done" ? "bg-trail" : "trail-dotted-y",
              )}
            />
          )}
          <StateDot state={state} size={12} className="relative mt-1" />
          <div
            className={cn(
              "min-w-0",
              state === "plan" && "text-muted-foreground",
            )}
          >
            <p className="text-[15px] leading-5 font-medium">{title}</p>
            <p className="text-[13px] leading-[1.125rem] text-muted-foreground">
              {note}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}

function Question({
  question,
  answers,
  catalogId,
  last,
  onAnswer,
}: {
  question: ImportQuestion;
  answers: ImportAnswers;
  catalogId: string | null;
  /** Nothing else is asked after this one. */
  last: boolean;
  onAnswer: (answers: ImportAnswers) => void;
}) {
  const t = useTranslations("Connections");
  const { type, resource } = question;
  const { name, days, field, ...asked } = useImportQuestion(
    question,
    answers,
    onAnswer,
  );
  const other = field === "closingDay" ? "dueDay" : "closingDay";
  const what = (
    <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-subtle/60 px-3.5 py-3">
      <BankMark catalogId={catalogId} />
      <div className="min-w-0 flex-[1_1_7rem]">
        <p className="text-[15px] leading-5 font-medium [overflow-wrap:anywhere]">
          {name}
        </p>
      </div>
      {resource.balance !== null && (
        <p className="ms-auto text-base leading-5 font-semibold">
          <MoneyValue value={resource.balance} currency={resource.currency} />
        </p>
      )}
    </div>
  );

  if (type === "known")
    return (
      <>
        {what}
        <ChoiceGrid
          label={t(`alreadyHere_${resource.kind}`)}
          value={asked.chosen}
          choices={asked.choices}
          onChoose={asked.choose}
        />
      </>
    );
  return (
    <>
      <p className="-mt-2 mb-4 text-[15px] leading-6 text-muted-foreground [overflow-wrap:anywhere]">
        {t("cardDaysNote", { card: name })}
      </p>
      <div className="mb-4 grid grid-cols-2 gap-2.5">
        {(["closingDay", "dueDay"] as const).map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={field === item}
            onClick={() => asked.setField(item)}
            className="min-w-0 rounded-lg border-2 border-divider bg-card px-3 py-2 text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-pressed:border-primary"
          >
            <span className="block text-[13px] leading-[1.125rem] text-muted-foreground">
              {t(item)}
            </span>
            <span className="block text-xl leading-7 font-semibold">
              {days[item] ? t("dayNumber", { day: days[item] }) : t("choose")}
            </span>
          </button>
        ))}
      </div>
      <DayGrid
        label={t(field)}
        value={days[field]}
        note={
          days[other]
            ? { day: days[other], label: t(`${other}Short`) }
            : undefined
        }
        onChoose={asked.chooseDay}
      />
      <Button
        className="mt-5 w-full"
        disabled={!asked.submitDays}
        onClick={() => asked.submitDays?.()}
      >
        {t(last ? "bringAll" : "next")}
      </Button>
    </>
  );
}
