"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { StateDot, type DotState } from "@/components/financial/state-dot";
import { Sum } from "@/components/financial/sum";
import { ChoiceGrid, ChoiceSearch, DayGrid } from "@/components/forms/choices";
import { StepFrame } from "@/components/forms/step-frame";
import { AccountsIcon, CardsIcon, InvestmentsIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Disclosure } from "@/components/ui/disclosure";
import { Field } from "@/components/ui/field";
import { useFormDialog } from "@/components/ui/form-dialog-context";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { useRecordDay } from "@/lib/use-day-month";
import { cn } from "@/lib/utils";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import type { FinanceProduct, FinanceResult } from "../ports";
import {
  arrivalOf,
  banksShown,
  banksToConnect,
  candidatesFor,
  importable,
  importQuestions,
  importSelections,
  nextQuestion,
  noAnswers,
  productsOf,
  type ImportAnswers,
  type ImportPreview,
  type ImportQuestion,
} from "../read-models/connect-flow";
import type {
  ConnectionsView,
  ConnectionView,
} from "../read-models/connections";
import { isConflict, useFinanceRequest } from "./connection-requests";
import { bankName, BankMark } from "./connection-words";

const legalLinks = {
  terms:
    "https://drive.google.com/file/d/11H_jnnBRYSJcAgh9sgUCjPhXH2-7FoNj/view",
  privacy:
    "https://www.celcoin.com.br/wp-content/uploads/2026/07/2026_V6.0_NORMA_DE_PRIVACIDADE_EXTERNA.pdf",
  compliance: "https://www.celcoin.com.br/compliance-e-regulatorio/",
} as const;
const legalLink = (name: keyof typeof legalLinks) =>
  function LegalLink(chunks: ReactNode) {
    return (
      <a
        className="font-medium text-primary underline"
        href={legalLinks[name]}
        target="_blank"
        rel="noreferrer"
      >
        {chunks}
      </a>
    );
  };
const links = {
  terms: legalLink("terms"),
  privacy: legalLink("privacy"),
  compliance: legalLink("compliance"),
};
const productIcons = {
  accounts: AccountsIcon,
  cards: CardsIcon,
  investments: InvestmentsIcon,
} as const;

type Step =
  "bank" | "authorise" | "read" | "question" | "done" | "leftOut" | "nothing";

/**
 * Connects a bank one question at a time: which one, what it may send, and then only what the bank
 * did not tell. Everything else comes in by itself (D-74). The CPF stays in this component, is sent
 * once and is forgotten.
 */
export function ConnectFlow({
  view,
  connection,
  start,
  onChanged,
  navigate,
}: {
  view: ConnectionsView;
  /** The bank that is connected again or whose data is still to come in. */
  connection?: ConnectionView;
  /** `read`: the authorization was already asked for, so it is looked at first. */
  start: "bank" | "authorise" | "read";
  /** Called on the way out, so the page behind does not change under the dialog. */
  onChanged: () => Promise<unknown>;
  navigate: (url: string) => void;
}) {
  const t = useTranslations("Connections");
  const legal = useTranslations("OpenFinance");
  const locale = useLocale();
  const recordDay = useRecordDay();
  const dialog = useFormDialog();
  const request = useFinanceRequest();
  const linked = view.linkage === "linked";
  const real = view.mode === "production";

  const [banks] = useState(() => banksToConnect(view));
  // A bank that the provider no longer lists cannot be asked for again: another one is chosen.
  const first =
    start === "authorise" &&
    !view.institutions.some(({ id }) => id === connection?.institutionId)
      ? "bank"
      : start;
  const [step, setStep] = useState<Step>(first);
  const [direction, setDirection] = useState(0);
  const [bankId, setBankId] = useState(connection?.institutionId ?? "");
  const [typed, setTyped] = useState("");
  const [left, setLeft] = useState<readonly FinanceProduct[]>([]);
  const [cpf, setCpf] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [id, setId] = useState(connection?.id ?? "");
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [answers, setAnswers] = useState<ImportAnswers>(noAnswers);
  /** The questions the person went through; the last one is on the screen. */
  const [trail, setTrail] = useState<readonly string[]>([]);
  const [result, setResult] = useState<FinanceResult | null>(null);
  const changed = useRef(false);

  const institution = view.institutions.find((item) => item.id === bankId);
  const bank = {
    catalogId:
      banks.find((item) => item.id === bankId)?.catalogId ??
      connection?.catalogId ??
      null,
    name: institution?.name ?? connection?.institutionName ?? "",
  };
  const name = bankName(bank);
  const offered = productsOf(institution);
  const products = linked
    ? offered
    : offered.filter((product) => !left.includes(product));

  const go = (next: Step, way = 1) => {
    setDirection(way);
    setStep(next);
  };
  const setPending = dialog?.setPending;
  /** One request at a time, with the dialog held open until it answers. */
  async function run(
    operation: () => Promise<void>,
    conflict: "conflict" | "createConflict" = "conflict",
  ) {
    setBusy(true);
    setPending?.(true);
    setError("");
    try {
      await operation();
    } catch (failure) {
      setError(isConflict(failure) ? legal(conflict) : t("requestError"));
    } finally {
      setBusy(false);
      setPending?.(false);
    }
  }
  const pathOf = (consent: string, action: string) =>
    `/${encodeURIComponent(consent)}/${action}`;

  async function send(
    consent: string,
    next: ImportPreview,
    given: ImportAnswers,
  ) {
    go("read");
    const imported = await request<FinanceResult>(pathOf(consent, "confirm"), {
      revision: next.revision,
      selections: importSelections(next, given),
    });
    changed.current = true;
    setResult(imported);
    go("done");
  }
  /** Reads the bank; stops only for what nobody else can answer. */
  async function bring(consent: string, given = answers) {
    go("read");
    changed.current = true;
    const next = await request<ImportPreview>(pathOf(consent, "preview"));
    setPreview(next);
    const question = nextQuestion(next, given);
    if (!importable(next).length) go("nothing");
    else if (question) {
      setTrail([question.key]);
      go("question");
    } else await send(consent, next, given);
  }
  /** The person may have confirmed at the bank since the last look. */
  async function resume() {
    if (connection!.status !== "authorised") {
      const { status } = await request<{ status: string }>(
        pathOf(id, "refresh"),
      );
      changed.current = true;
      if (status !== "authorised") {
        if (linked) {
          setError(legal("linkedAction"));
          return;
        }
        setNotice(t("notYetAuthorised"));
        go("authorise");
        return;
      }
    }
    await bring(id);
  }
  async function authorise() {
    const document = cpf.replace(/\D/gu, "");
    setCpf("");
    setNotice("");
    const created = await request<{
      id: string;
      status: string;
      authorizationUrl?: string | null;
    }>("", {
      institutionId: bankId,
      products,
      ...(!linked && { cpf: document }),
      acceptedTerms: true,
    });
    changed.current = true;
    setId(created.id);
    if (created.authorizationUrl) {
      setNotice(legal("openingBank"));
      navigate(created.authorizationUrl);
    } else if (created.status === "authorised") await bring(created.id);
    else {
      setNotice(
        legal(
          linked
            ? "linkedAction"
            : real
              ? "pendingNoticeReal"
              : "pendingNotice",
        ),
      );
    }
  }
  function answer(given: ImportAnswers) {
    if (!preview) return;
    setAnswers(given);
    const question = nextQuestion(preview, given);
    if (question) {
      setTrail([...trail, question.key]);
      go("question");
    } else void run(() => send(id, preview, given));
  }

  const latest = useRef({ resume, run, onChanged });
  useLayoutEffect(() => {
    latest.current = { resume, run, onChanged };
  });
  const started = useRef(false);
  useEffect(() => {
    if (first !== "read" || started.current) return;
    started.current = true;
    void latest.current.run(() => latest.current.resume());
  }, [first]);
  useEffect(
    () => () => {
      if (changed.current) void latest.current.onChanged();
    },
    [],
  );

  const depth =
    step === "authorise" && first === "bank"
      ? 1
      : step === "question"
        ? trail.length - 1
        : step === "leftOut"
          ? 1
          : 0;
  const back = useCallback(
    (count = 1) => {
      setError("");
      setNotice("");
      setDirection(-1);
      if (step === "question") setTrail((before) => before.slice(0, -count));
      else setStep(step === "leftOut" ? "done" : "bank");
    },
    [step],
  );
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
  const messages = (
    <>
      {error && (
        <Notice tone="danger" role="alert" className="mb-4">
          {error}
        </Notice>
      )}
      {notice && <Notice className="mb-4">{notice}</Notice>}
    </>
  );

  if (step === "bank") {
    const shown = banksShown(banks, typed);
    const choose = (chosen: string) => {
      setBankId(chosen);
      go("authorise");
    };
    const choices = shown.map((item) => ({
      value: item.id,
      label: bankName(item),
      mark: <BankMark catalogId={item.catalogId} />,
    }));
    return (
      <StepFrame flow={frame()} title={t("whichBank")}>
        {messages}
        {linked && (
          <p className="-mt-2 mb-4 text-[15px] leading-6 text-muted-foreground">
            {t(banks.length ? "linkedBanks" : "linkedAllHere")}
          </p>
        )}
        <ChoiceSearch
          label={t("searchBank")}
          query={typed}
          onQuery={setTyped}
          only={choices.length === 1 ? choices[0] : undefined}
          onChoose={choose}
          status={typed.trim() && !choices.length ? t("noBank") : null}
        >
          <ChoiceGrid
            label={t("whichBank")}
            choices={choices}
            searchable={false}
            paired
            onChoose={choose}
          />
        </ChoiceSearch>
        <p className="mt-4 text-[15px] leading-6 text-muted-foreground">
          {t.rich("notFoundImport", {
            link: (chunks) => (
              <Link
                href="/app/imports/new"
                className="font-semibold text-primary hover:underline"
              >
                {chunks}
              </Link>
            ),
          })}
        </p>
      </StepFrame>
    );
  }

  if (step === "authorise") {
    const ready =
      accepted &&
      products.length > 0 &&
      (linked || cpf.replace(/\D/gu, "").length === 11);
    return (
      <StepFrame
        flow={frame()}
        title={t("whatItSends")}
        note={name}
        mark={<BankMark catalogId={bank.catalogId} />}
        large
      >
        {messages}
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (ready && !busy) void run(authorise, "createConflict");
          }}
        >
          <fieldset disabled={busy} className="min-w-0">
            <legend className="sr-only">{legal("products")}</legend>
            <div className="divide-y divide-divider">
              {offered.map((product) => {
                const Icon = productIcons[product];
                const row = (
                  <>
                    <Icon
                      aria-hidden="true"
                      className="size-5 shrink-0 text-muted-foreground"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] leading-5 font-medium">
                        {legal(product)}
                      </span>
                      <span className="block text-[13px] leading-[1.125rem] text-muted-foreground">
                        {legal(`${product}Description`)}
                      </span>
                    </span>
                  </>
                );
                const look = "flex min-h-15 items-center gap-3 py-2.5";
                return linked ? (
                  <div key={product} className={look}>
                    {row}
                  </div>
                ) : (
                  <label key={product} className={cn(look, "cursor-pointer")}>
                    {row}
                    <Checkbox
                      checked={!left.includes(product)}
                      onChange={(event) =>
                        setLeft(
                          event.target.checked
                            ? left.filter((item) => item !== product)
                            : [...left, product],
                        )
                      }
                    />
                  </label>
                );
              })}
            </div>
            <p className="my-4 rounded-lg bg-subtle/60 px-3.5 py-3 text-[15px] leading-[1.35rem]">
              {t("onlyReads")}
            </p>
            {!linked && (
              <Field
                label={legal(real ? "cpfReal" : "cpf")}
                hint={legal("cpfHint")}
                className="mb-3"
              >
                <Input
                  value={cpf}
                  onChange={(event) => setCpf(maskCpf(event.target.value))}
                  inputMode="numeric"
                  autoComplete="off"
                  required
                />
              </Field>
            )}
            <Checkbox
              required
              checked={accepted}
              onChange={(event) => setAccepted(event.target.checked)}
              className="items-start py-2 text-[15px] leading-[1.35rem] [&>span:first-child]:mt-[0.175rem]"
              label={
                linked ? legal("linkedAccept") : legal.rich("accept", links)
              }
            />
            {!linked && (
              <Disclosure summary={t("learnMore")}>
                <div className="space-y-2 text-[13px] leading-5 text-muted-foreground">
                  <p>{legal("purpose")}</p>
                  <p>{legal("duration")}</p>
                  <p>{legal("newResources")}</p>
                  <p>
                    {legal(real ? "authoriseNoticeReal" : "authoriseNotice")}
                  </p>
                  <p>{legal.rich("terms", links)}</p>
                </div>
              </Disclosure>
            )}
            <Button
              type="submit"
              className="mt-4 w-full"
              disabled={!ready || busy}
              aria-busy={busy}
            >
              {t(linked ? "bringData" : "authoriseAtBank")}
            </Button>
          </fieldset>
        </form>
      </StepFrame>
    );
  }

  if (step === "read")
    return (
      <StepFrame flow={frame()} title={t("bringing")}>
        {messages}
        <p
          role="status"
          className="-mt-2 mb-4 text-[15px] leading-6 text-muted-foreground"
        >
          {busy ? t("fewSeconds") : ""}
        </p>
        <Progress
          items={[
            { state: "done", title: t("stepAuthorised"), note: name },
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
          <Button
            className="mt-5 w-full"
            onClick={() =>
              void run(() => (preview || !connection ? bring(id) : resume()))
            }
          >
            {t("tryAgain")}
          </Button>
        )}
      </StepFrame>
    );

  const question =
    preview &&
    importQuestions(preview, answers).find(({ key }) => key === trail.at(-1));
  if (step === "question" && question)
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
          answers={answers}
          catalogId={bank.catalogId}
          last={
            !nextQuestion(preview, {
              ...answers,
              days: {
                ...answers.days,
                [question.resource.externalId]: { closingDay: 1, dueDay: 1 },
              },
            })
          }
          onAnswer={answer}
        />
      </StepFrame>
    );

  if (step === "nothing" || !preview || !result)
    return (
      <StepFrame
        flow={frame()}
        title={t("nothingYet")}
        note={name}
        mark={<BankMark catalogId={bank.catalogId} />}
        large
      >
        <Notice>{legal("awaitingResources")}</Notice>
        <Finish label={t("finish")} />
      </StepFrame>
    );

  const issues = preview.issues ?? [];
  if (step === "leftOut")
    return (
      <StepFrame flow={frame()} title={t("leftOutTitle")}>
        <p className="-mt-2 mb-3 text-[15px] leading-6 text-muted-foreground">
          {legal("issuesNotice")}
        </p>
        <ul className="divide-y divide-divider">
          {issues.map((issue, index) => (
            <li
              key={`${issue.resourceId}:${issue.externalId}:${index}`}
              className="py-2.5"
            >
              <p className="text-[15px] leading-5 font-medium [overflow-wrap:anywhere]">
                {issue.description || legal("issueDescription")}
              </p>
              <p className="text-[13px] leading-5 text-muted-foreground">
                {/^\d{4}-\d{2}-\d{2}$/u.test(issue.date)
                  ? recordDay(issue.date)
                  : legal("dateUnknown")}
                {". "}
                {legal(issueReasons[issue.reason])}
              </p>
            </li>
          ))}
        </ul>
      </StepFrame>
    );

  const arrival = arrivalOf(preview);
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
      mark={<BankMark catalogId={bank.catalogId} />}
      large
    >
      {result.failed > 0 && (
        <Notice tone="danger" role="alert" className="mb-4">
          {result.failedNames?.length
            ? legal("failedNotice", {
                names: new Intl.ListFormat(locale).format(result.failedNames),
              })
            : legal("failedNoticeUnnamed")}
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
        <p className="mt-4 rounded-lg bg-subtle/60 px-3.5 py-3 text-[15px] leading-[1.35rem]">
          {t("entriesSince", {
            count: arrival.entries,
            day: arrival.since ? recordDay(arrival.since) : "",
            dated: arrival.since ? "yes" : "no",
          })}
        </p>
      )}
      <Finish label={t("finish")}>
        {issues.length > 0 && (
          <Button variant="outline" onClick={() => go("leftOut")}>
            {t("reviewLeftOut", { count: issues.length })}
          </Button>
        )}
      </Finish>
    </StepFrame>
  );
}

const issueReasons = {
  "missing-fields": "issueMissing",
  "possible-duplicate": "issueDuplicate",
  "manual-conflict": "issueConflict",
  "unsupported-movement": "issueUnsupported",
} as const;

const maskCpf = (typed: string) =>
  typed
    .replace(/\D/gu, "")
    .slice(0, 11)
    .replace(/^(\d{3})(\d)/u, "$1.$2")
    .replace(/^(\d{3}\.\d{3})(\d)/u, "$1.$2")
    .replace(/^(\d{3}\.\d{3}\.\d{3})(\d)/u, "$1-$2");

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
  question: { type, resource },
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
  const { externalId, kind } = resource;
  const [days, setDays] = useState<{ closingDay?: number; dueDay?: number }>(
    answers.days[externalId] ?? {},
  );
  const [field, setField] = useState<"closingDay" | "dueDay">("closingDay");
  const other = field === "closingDay" ? "dueDay" : "closingDay";
  const name =
    kind === "investment"
      ? t("count_investment", { count: resource.count ?? 1 })
      : resource.name;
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

  if (type === "known") {
    const another = "";
    const given = answers.known[externalId];
    return (
      <>
        {what}
        <ChoiceGrid
          label={t(`alreadyHere_${kind}`)}
          value={given === undefined ? undefined : (given ?? another)}
          choices={[
            ...candidatesFor(resource, answers).map(({ id, nickname }) => ({
              value: id,
              label: t("yesItIs", { name: nickname }),
              note: t("yesItIsNote"),
            })),
            {
              value: another,
              label: t(`noAnother_${kind}`),
              note: t(`noAnotherNote_${kind}`),
            },
          ]}
          onChoose={(value) =>
            onAnswer({
              ...answers,
              known: { ...answers.known, [externalId]: value || null },
            })
          }
        />
      </>
    );
  }
  const { closingDay, dueDay } = days;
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
            onClick={() => setField(item)}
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
        onChoose={(day) => {
          setDays({ ...days, [field]: day });
          if (field === "closingDay" && !dueDay) setField("dueDay");
        }}
      />
      <Button
        className="mt-5 w-full"
        disabled={!closingDay || !dueDay}
        onClick={() =>
          closingDay &&
          dueDay &&
          onAnswer({
            ...answers,
            days: { ...answers.days, [externalId]: { closingDay, dueDay } },
          })
        }
      >
        {t(last ? "bringAll" : "next")}
      </Button>
    </>
  );
}
