"use client";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { ArrowLeft, ArrowRight, Check, Loader2 } from "lucide-react";
import { Amount } from "@/components/financial/amount";
import { useFinancialPrivacy } from "@/components/financial/privacy-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { useHydrated } from "@/lib/use-hydrated";
import { cn } from "@/lib/utils";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";
import {
  mappingComplete,
  maxFileLines,
  readingCheck,
  rememberedConfig,
  suggestConfig,
  toCsvOptions,
  toOperationOptions,
  type MappingConfig,
  type TargetKind,
} from "../read-models/csv-mapping";
import { savedCsvOptions } from "../domain/csv-layout";
import type { RememberedLayout } from "../read-models/imports";
import { FileStep } from "./file-step";
import { MappingStep } from "./mapping-step";
import { PreviewStep, type PreviewRow } from "./preview-step";
import { ResultStep } from "./result-step";
import { TargetStep } from "./target-step";
import type {
  CommittedBatch,
  Destination,
  LedgerPreview,
  LoadedFile,
  OperationsResult,
  WizardInitial,
} from "./wizard-types";

type Step = "target" | "file" | "mapping" | "preview" | "result";
const inlineLink = "font-medium text-primary hover:underline";

function Stepper({
  steps,
  current,
  locked,
  onGo,
}: {
  steps: readonly Step[];
  current: Step;
  locked: boolean;
  onGo: (step: Step) => void;
}) {
  const t = useTranslations("Imports");
  const position = steps.indexOf(current);
  return (
    <nav aria-label={t("stepsLabel")} className="mb-3">
      <ol className="flex min-w-0 items-center gap-1.5">
        {steps.map((step, index) => {
          const done = index < position;
          const active = step === current;
          const mark = (
            <span
              aria-hidden="true"
              className={cn(
                "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
                active
                  ? "bg-primary text-primary-foreground"
                  : done
                    ? "bg-primary-soft text-primary"
                    : "bg-subtle text-muted-foreground",
              )}
            >
              {done ? <Check className="size-3.5" /> : index + 1}
            </span>
          );
          const name = (
            <span
              className={cn(
                "text-[13px] font-medium whitespace-nowrap",
                active ? "text-foreground" : "text-muted-foreground",
                !active && "max-sm:sr-only",
              )}
            >
              {t(`step_${step}`)}
            </span>
          );
          return (
            <li
              key={step}
              className="flex min-w-0 items-center gap-1.5"
              aria-current={active ? "step" : undefined}
            >
              {index > 0 && (
                <span
                  aria-hidden="true"
                  className="h-px w-3 bg-divider sm:w-5"
                />
              )}
              {done && !locked ? (
                <button
                  type="button"
                  onClick={() => onGo(step)}
                  className="-mx-1 flex min-h-11 items-center gap-1.5 rounded-control px-1 hover:bg-subtle pointer-fine:min-h-7"
                >
                  {mark}
                  {name}
                </button>
              ) : (
                <span className="flex min-h-11 items-center gap-1.5 pointer-fine:min-h-7">
                  {mark}
                  {name}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function ImportWizard({
  accounts,
  cards,
  brokers,
  layouts,
  initial,
}: {
  accounts: Destination[];
  cards: Destination[];
  brokers: Destination[];
  /** How earlier files of each destination were read, newest first. */
  layouts: RememberedLayout[];
  initial: WizardInitial;
}) {
  const t = useTranslations("Imports");
  const format = useFormatter();
  const { hidden } = useFinancialPrivacy();
  const hydrated = useHydrated();
  const mutation = useMutation();
  const heading = useRef<HTMLHeadingElement>(null);
  const requestId = useRef<string | null>(null);
  const [step, setStep] = useState<Step>("target");
  const [kind, setKind] = useState<TargetKind>(initial.kind);
  const [ids, setIds] = useState(initial.ids);
  const [cycleChoice, setCycleChoice] = useState(initial.cycle);
  const [file, setFile] = useState<LoadedFile | null>(null);
  const [config, setConfig] = useState<MappingConfig | null>(null);
  const configKey = useRef("");
  const [reused, setReused] = useState(false);
  const [learned, setLearned] = useState<RememberedLayout[]>([]);
  const [ledger, setLedger] = useState<LedgerPreview | null>(null);
  const [operations, setOperations] = useState<OperationsResult | null>(null);
  const [chosen, setChosen] = useState<ReadonlySet<number>>(new Set());
  const [committed, setCommitted] = useState<{
    counts: {
      imported: number;
      duplicate: number;
      skipped: number;
      rejected: number;
    };
    batchId: string | null;
  } | null>(null);
  const moved = useRef(false);
  useEffect(() => {
    // Keeps keyboard and screen reader users on the step that just opened.
    if (moved.current) heading.current?.focus();
    moved.current = true;
  }, [step]);

  const destinations =
    kind === "account" ? accounts : kind === "card" ? cards : brokers;
  const destination =
    destinations.find((item) => item.id === ids[kind]) ?? destinations[0];
  const cycle =
    kind === "card" ? (cycleChoice ?? destination?.currentCycle ?? "") : "";
  const steps: readonly Step[] =
    file?.format === "ofx"
      ? ["target", "file", "preview", "result"]
      : ["target", "file", "mapping", "preview", "result"];

  const go = setStep;
  function openMapping(loaded: LoadedFile) {
    const key = `${kind}:${destination!.id}:${loaded.key}`;
    if (!config || configKey.current !== key) {
      configKey.current = key;
      const earlier = rememberedConfig(loaded.content, kind, destination!.id, [
        ...learned,
        ...layouts,
      ]);
      setReused(earlier !== null);
      setConfig(earlier ?? suggestConfig(loaded.content, kind));
    }
    go("mapping");
  }
  const ledgerBody = () => ({
    format: file!.format,
    fileName: file!.name.slice(0, 200),
    content: file!.content,
    target:
      kind === "card"
        ? { type: "card", id: destination!.id, cycle }
        : { type: "account", id: destination!.id },
    ...(file!.format === "csv" ? { options: toCsvOptions(config!) } : {}),
  });
  const operationsBody = (apply: boolean) => ({
    requestId: requestId.current!,
    fileName: file!.name.slice(0, 200),
    content: file!.content,
    accountId: destination!.id,
    apply,
    ...toOperationOptions(config!),
  });
  async function runPreview() {
    // A new reading is a new intention; a retry of the same confirmation keeps its id.
    requestId.current = crypto.randomUUID();
    setChosen(new Set());
    if (kind === "operations") {
      const data = await mutation.send(
        "/api/imports/operations",
        "POST",
        operationsBody(false),
      );
      if (data) {
        setOperations(data);
        go("preview");
      }
      return;
    }
    const data = await mutation.send(
      "/api/imports/preview",
      "POST",
      ledgerBody(),
    );
    if (data) {
      setLedger(data);
      go("preview");
    }
  }
  /** The next file of this visit already starts from what was just confirmed. */
  function learn(counts: { imported: number; duplicate: number }) {
    if (file!.format !== "csv" || counts.imported + counts.duplicate === 0)
      return;
    const options =
      kind === "operations"
        ? toOperationOptions(config!)
        : toCsvOptions(config!);
    setLearned((current) => [
      {
        target: { type: kind, id: destination!.id },
        options: savedCsvOptions(
          file!.content,
          options,
        ) as RememberedLayout["options"],
      },
      ...current,
    ]);
  }
  async function confirm() {
    if (kind === "operations") {
      const data: OperationsResult | null = await mutation.send(
        "/api/imports/operations",
        "POST",
        operationsBody(true),
      );
      if (data) {
        learn({
          imported: data.counts.new,
          duplicate: data.counts.duplicate,
        });
        setCommitted({
          counts: {
            imported: data.counts.new,
            duplicate: data.counts.duplicate,
            skipped: 0,
            rejected: data.counts.rejected,
          },
          batchId: null,
        });
        go("result");
      }
      return;
    }
    const data: { batch: CommittedBatch } | null = await mutation.send(
      "/api/imports",
      "POST",
      {
        ...ledgerBody(),
        requestId: requestId.current,
        decisions: [...chosen].map((line) => ({ line, action: "import" })),
      },
    );
    if (data) {
      learn(data.batch.counts);
      setCommitted({ counts: data.batch.counts, batchId: data.batch.id });
      go("result");
    }
  }
  function restart() {
    setFile(null);
    setConfig(null);
    configKey.current = "";
    setLedger(null);
    setOperations(null);
    setCommitted(null);
    setChosen(new Set());
    go("file");
  }

  const check = useMemo(
    () =>
      step === "mapping" && file && config
        ? readingCheck(file.content, config, kind)
        : null,
    [step, file, config, kind],
  );
  const tooManyLines = (check?.total ?? 0) > maxFileLines;

  const previewRows: PreviewRow[] = useMemo(() => {
    if (kind === "operations")
      return (operations?.rows ?? []).slice(0, 500).map((row) => ({
        line: row.line,
        state: row.status,
        title: row.type
          ? `${row.ticker || t("tickerMissing")} · ${t(`operation_${row.type}`)}`
          : row.ticker || t("tickerMissing"),
        date: row.date,
        amount: row.price,
        reason: row.reason,
        detail: row.quantity ? (
          <>
            {t("operationQuantity")}{" "}
            <Amount
              value={format.number(Number(row.quantity), {
                maximumFractionDigits: 2,
              })}
              hidden={hidden}
              hiddenLabel={t("hiddenQuantity")}
            />
            {row.costs && row.costs !== "0.00" && (
              <>
                {" · "}
                {t("operationCosts")} <MoneyValue value={row.costs} />
              </>
            )}
          </>
        ) : undefined,
      }));
    return (ledger?.rows ?? []).map((row) => ({
      line: row.line,
      state: row.state,
      title: row.description || t("descriptionMissing"),
      date: row.date,
      amount: row.amount,
      payee: row.payee,
      reason: row.reason,
      ruleName: row.ruleName,
      match: row.match,
      beforeReference: row.beforeReference,
    }));
  }, [kind, operations, ledger, t, format, hidden]);

  const newCount =
    kind === "operations"
      ? (operations?.counts.new ?? 0)
      : (ledger?.counts.new ?? 0) + chosen.size;
  const rejectedCount =
    kind === "operations"
      ? 0 // Operations keep no batch to correct: the broker file itself is fixed and sent again.
      : (ledger?.counts.rejected ?? 0);
  const totalLines =
    kind === "operations"
      ? (operations?.rows.length ?? 0)
      : (ledger?.totalLines ?? 0);
  const repeated = kind !== "operations" && (ledger?.counts.duplicate ?? 0) > 0;
  // A repeated file's rejected lines are already in its earlier batch, where they get corrected:
  // a second batch of the same lines would invite correcting them twice.
  const canConfirm = newCount > 0 || (rejectedCount > 0 && !repeated);
  const currency = destination?.currency ?? "BRL";
  const unknownTicker =
    kind === "operations" &&
    operations?.rows.some((row) => row.reason === "unknownTicker");

  const notices: ReactNode =
    step === "preview" ? (
      <div className="flex flex-col gap-2 empty:hidden">
        {kind !== "operations" && ledger?.currencyMismatch && (
          <Notice tone="warning" role="note">
            {t("currencyMismatch", { currency })}
          </Notice>
        )}
        {kind !== "operations" &&
          (ledger?.counts.possibleDuplicate ?? 0) > 0 && (
            <Notice role="note">{t("possibleNote")}</Notice>
          )}
        {kind === "account" && (ledger?.counts.beforeReference ?? 0) > 0 && (
          <Notice tone="warning" role="note">
            {t("beforeReferenceNote", {
              count: ledger!.counts.beforeReference,
            })}{" "}
            <Link
              href={`/app/accounts/${destination?.id}`}
              target="_blank"
              rel="noopener"
              className={inlineLink}
            >
              {t("beforeReferenceAction")}
            </Link>
          </Notice>
        )}
        {kind === "card" && (ledger?.counts.new ?? 0) > 0 && (
          <p className="text-xs leading-4 text-muted-foreground">
            {t("cardSignNote")}
          </p>
        )}
        {unknownTicker && (
          <Notice tone="warning" role="note">
            {t("unknownTickerNote")}{" "}
            <Link
              href="/app/investments/assets"
              target="_blank"
              rel="noopener"
              className={inlineLink}
            >
              {t("unknownTickerAction")}
            </Link>
          </Notice>
        )}
        {totalLines === 0 && (
          <Notice tone="warning" role="note">
            {t("previewNoLines")}
          </Notice>
        )}
        {totalLines > 0 &&
          !canConfirm &&
          (ledger?.counts.possibleDuplicate ?? 0) === 0 && (
            <Notice role="note">
              {t(rejectedCount > 0 ? "nothingNewRejected" : "nothingNew")}
            </Notice>
          )}
      </div>
    ) : null;

  const counts =
    kind === "operations"
      ? {
          new: operations?.counts.new ?? 0,
          duplicate: operations?.counts.duplicate ?? 0,
          rejected: operations?.counts.rejected ?? 0,
        }
      : {
          new: ledger?.counts.new ?? 0,
          possibleDuplicate: ledger?.counts.possibleDuplicate ?? 0,
          duplicate: ledger?.counts.duplicate ?? 0,
          rejected: ledger?.counts.rejected ?? 0,
          ...(kind === "account"
            ? { beforeReference: ledger?.counts.beforeReference ?? 0 }
            : {}),
        };

  const context =
    step === "target"
      ? null
      : [destination?.label, file && step !== "file" ? file.name : null]
          .filter(Boolean)
          .join(" · ");
  const fileBlocked = !file || (kind === "operations" && file.format !== "csv");
  const pending = mutation.pending;
  const spinner = pending && (
    <Loader2
      aria-hidden="true"
      className="animate-spin motion-reduce:animate-none"
    />
  );
  const targetLink =
    kind === "account"
      ? {
          href: `/app/transactions?accountIds=${destination?.id}`,
          label: t("resultOpenAccount"),
        }
      : kind === "card"
        ? {
            href: `/app/cards/${destination?.id}`,
            label: t("resultOpenCard"),
          }
        : {
            href: "/app/investments",
            label: t("resultOpenInvestments"),
          };

  return (
    <div className="w-full min-w-0">
      <Stepper
        steps={steps}
        current={step}
        locked={step === "result"}
        onGo={go}
      />
      <Card className="min-w-0 p-3.5 sm:p-4">
        <div className="mb-3">
          <h2
            ref={heading}
            tabIndex={-1}
            className="text-[15px] leading-5 font-semibold"
          >
            {t(`stepTitle_${step}`)}
          </h2>
          {context && (
            <p className="mt-0.5 text-xs leading-4 text-muted-foreground [overflow-wrap:anywhere]">
              {context}
            </p>
          )}
        </div>
        {step === "target" && (
          <TargetStep
            kind={kind}
            onKind={setKind}
            destinations={destinations}
            selected={destination?.id ?? ""}
            onSelected={(id) => {
              setIds((current) => ({ ...current, [kind]: id }));
              setCycleChoice(null);
            }}
            cycle={cycle}
            onCycle={setCycleChoice}
          />
        )}
        {step === "file" && (
          <FileStep kind={kind} file={file} onFile={setFile} />
        )}
        {step === "mapping" && file && config && (
          <MappingStep
            content={file.content}
            kind={kind}
            config={config}
            onConfig={setConfig}
            reused={reused}
          />
        )}
        {step === "preview" && (
          <PreviewStep
            rows={previewRows}
            totalLines={totalLines}
            counts={counts}
            currency={currency}
            chosen={chosen}
            onToggle={(line, on) =>
              setChosen((current) => {
                const next = new Set(current);
                if (on) next.add(line);
                else next.delete(line);
                return next;
              })
            }
            notices={notices}
            aside={
              kind !== "operations" && ledger?.statementBalance ? (
                <p className="text-xs leading-4 text-muted-foreground">
                  {t("statementBalance", {
                    date: format.dateTime(
                      new Date(`${ledger.statementBalance.date}T12:00:00Z`),
                      { dateStyle: "medium", timeZone: "UTC" },
                    ),
                  })}{" "}
                  <span className="font-medium text-foreground">
                    <MoneyValue
                      value={ledger.statementBalance.amount}
                      currency={currency}
                    />
                  </span>
                </p>
              ) : undefined
            }
          />
        )}
        {step === "result" && committed && (
          <ResultStep
            counts={committed.counts}
            batchId={committed.batchId}
            targetHref={targetLink.href}
            targetLabel={targetLink.label}
            showReview={kind === "account"}
            onAgain={restart}
          />
        )}
        {mutation.error && (
          <div className="mt-3">
            <MutationError error={mutation.error} reviewHref="/app/imports" />
          </div>
        )}
        {tooManyLines && (
          <div className="mt-3">
            <Notice tone="danger" role="alert">
              {t("tooManyLines", { max: maxFileLines })}
            </Notice>
          </div>
        )}
        {step !== "result" && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-divider pt-3">
            {step === "target" ? (
              <Button asChild variant="ghost">
                <Link href="/app/imports">{t("cancel")}</Link>
              </Button>
            ) : (
              <Button
                variant="ghost"
                disabled={pending}
                onClick={() =>
                  go(
                    step === "file"
                      ? "target"
                      : step === "mapping"
                        ? "file"
                        : file?.format === "ofx"
                          ? "file"
                          : "mapping",
                  )
                }
              >
                <ArrowLeft aria-hidden="true" />
                {t("back")}
              </Button>
            )}
            <div className="ms-auto flex min-w-0 flex-wrap items-center justify-end gap-x-3 gap-y-2">
              {step === "target" && (
                <Button
                  disabled={
                    !hydrated || !destination || (kind === "card" && !cycle)
                  }
                  onClick={() => go("file")}
                >
                  {t("next")}
                  <ArrowRight aria-hidden="true" />
                </Button>
              )}
              {step === "file" && (
                <Button
                  disabled={fileBlocked || pending}
                  aria-busy={pending}
                  onClick={() =>
                    file!.format === "csv" ? openMapping(file!) : runPreview()
                  }
                >
                  {spinner}
                  {t("next")}
                  <ArrowRight aria-hidden="true" />
                </Button>
              )}
              {step === "mapping" && (
                <Button
                  disabled={
                    !config ||
                    !mappingComplete(config, kind) ||
                    tooManyLines ||
                    pending
                  }
                  aria-busy={pending}
                  onClick={runPreview}
                >
                  {spinner}
                  {t("seePreview")}
                  <ArrowRight aria-hidden="true" />
                </Button>
              )}
              {step === "preview" && (
                <>
                  <p className="text-xs leading-4 text-muted-foreground">
                    {t("nothingSaved")}
                  </p>
                  {canConfirm ? (
                    <Button
                      disabled={pending}
                      aria-busy={pending}
                      onClick={confirm}
                    >
                      {spinner}
                      {newCount > 0
                        ? t(
                            kind === "operations"
                              ? "confirmOperations"
                              : "confirmImport",
                            { count: newCount },
                          )
                        : t("confirmRejectedOnly")}
                    </Button>
                  ) : (
                    <Button asChild>
                      <Link href="/app/imports">{t("backToList")}</Link>
                    </Button>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
