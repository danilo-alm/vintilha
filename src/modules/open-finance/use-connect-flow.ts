import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useTranslations } from "next-intl";
import type { FinanceResult } from "./ports";
import { bankName } from "./connection-texts";
import { isConflict, type FinanceRequest } from "./finance-request";
import {
  arrivalOf,
  importable,
  importQuestions,
  importSelections,
  itemIdIn,
  nextQuestion,
  noAnswers,
  type ImportAnswers,
  type ImportPreview,
  type LinkOutcome,
} from "./read-models/connect-flow";
import type { ConnectionView } from "./read-models/connections";

export type ConnectStep =
  "bank" | "id" | "read" | "question" | "done" | "leftOut" | "nothing";
/** A bank of the catalog, or the name of one outside it. */
export interface ChosenBank {
  catalogId: string | null;
  name: string;
}

/**
 * Adds a bank one question at a time: which one, its identifier on Pluggy, and then only what the
 * bank did not tell. Everything else comes in by itself (D-74). Draws nothing: the site and the
 * app show the same steps, each with its own components.
 */
export function useConnectFlow({
  connection,
  bank: given,
  start,
  request,
  onChanged,
  onBusy,
}: {
  /** The bank that gets another identifier or whose data is still to come in. */
  connection?: ConnectionView;
  /** Already chosen on the page. */
  bank?: ChosenBank;
  start: "bank" | "id" | "read";
  request: FinanceRequest;
  /** Called on the way out, so the page behind does not change under the steps. */
  onChanged: () => Promise<unknown>;
  /** The steps cannot be left while a request is on its way. */
  onBusy?: (busy: boolean) => void;
}) {
  const t = useTranslations("Connections");
  const [step, setStep] = useState<ConnectStep>(start);
  const [direction, setDirection] = useState(0);
  const [bank, setBank] = useState<ChosenBank>(
    given ?? {
      catalogId: connection?.catalogId ?? null,
      name: connection?.institutionName ?? "",
    },
  );
  const [first, setFirst] = useState(start);
  const [typed, setTyped] = useState("");
  const [itemId, setItemId] = useState("");
  const [error, setError] = useState("");
  /** What is missing is on Pluggy, so the way there is offered. */
  const [atPluggy, setAtPluggy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [id, setId] = useState(connection?.id ?? "");
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [answers, setAnswers] = useState<ImportAnswers>(noAnswers);
  /** The questions the person went through; the last one is on the screen. */
  const [trail, setTrail] = useState<readonly string[]>([]);
  const [result, setResult] = useState<FinanceResult | null>(null);
  const changed = useRef(false);

  const go = (next: ConnectStep, way = 1) => {
    setDirection(way);
    setStep(next);
  };
  const clear = () => {
    setError("");
    setAtPluggy(false);
  };
  /** One request at a time, with the dialog held open until it answers. */
  async function run(operation: () => Promise<void>) {
    setBusy(true);
    onBusy?.(true);
    clear();
    try {
      await operation();
    } catch {
      setError(t("requestError"));
    } finally {
      setBusy(false);
      onBusy?.(false);
    }
  }
  const pathOf = (connectionId: string, action: string) =>
    `/${encodeURIComponent(connectionId)}/${action}`;

  async function send(
    connectionId: string,
    next: ImportPreview,
    said: ImportAnswers,
  ) {
    go("read");
    try {
      const imported = await request<FinanceResult>(
        pathOf(connectionId, "confirm"),
        "POST",
        {
          revision: next.revision,
          selections: importSelections(next, said),
        },
      );
      changed.current = true;
      setResult(imported);
      go("done");
    } catch (failure) {
      if (!isConflict(failure)) throw failure;
      setError(t("conflict"));
    }
  }
  /** Reads the bank; stops only for what nobody else can answer. */
  async function bring(connectionId: string, said = answers) {
    go("read");
    changed.current = true;
    let next: ImportPreview;
    try {
      next = await request<ImportPreview>(
        pathOf(connectionId, "preview"),
        "POST",
      );
    } catch (failure) {
      if (!isConflict(failure)) throw failure;
      setError(t("askedToConfirmNote"));
      setAtPluggy(true);
      return;
    }
    setPreview(next);
    const question = nextQuestion(next, said);
    if (!importable(next).length) go("nothing");
    else if (question) {
      setTrail([question.key]);
      go("question");
    } else await send(connectionId, next, said);
  }
  async function link(item: string) {
    const answer = connection
      ? await request<LinkOutcome>(pathOf(connection.id, "item"), "POST", {
          itemId: item,
        })
      : await request<LinkOutcome>("", "POST", {
          bank: bank.catalogId
            ? { institutionId: bank.catalogId }
            : { name: bank.name },
          itemId: item,
        });
    switch (answer.outcome) {
      case "linked":
        setId(answer.id);
        return bring(answer.id);
      case "taken":
        return setError(t("idTaken", { bank: answer.bank }));
      case "not-found":
        return setError(t("idNotFound"));
      case "test-only":
        return setError(t("idTestOnly"));
      case "refused":
        changed.current = true;
        return setError(t("idKeysRefused"));
    }
  }

  const latest = useRef({ bring, run, onChanged });
  useLayoutEffect(() => {
    latest.current = { bring, run, onChanged };
  });
  const started = useRef(false);
  useEffect(() => {
    if (start !== "read" || !connection || started.current) return;
    started.current = true;
    void latest.current.run(() => latest.current.bring(connection.id));
  }, [start, connection]);
  useEffect(
    () => () => {
      if (changed.current) void latest.current.onChanged();
    },
    [],
  );

  const depth =
    step === "id"
      ? first === "bank"
        ? 1
        : 0
      : step === "question"
        ? trail.length - 1
        : step === "leftOut"
          ? 1
          : 0;
  const back = useCallback(
    (count = 1) => {
      setError("");
      setAtPluggy(false);
      setDirection(-1);
      if (step === "question") setTrail((before) => before.slice(0, -count));
      else setStep(step === "leftOut" ? "done" : "bank");
    },
    [step],
  );
  const question =
    (step === "question" &&
      preview &&
      importQuestions(preview, answers).find(
        ({ key }) => key === trail.at(-1),
      )) ||
    null;
  return {
    step,
    direction,
    depth,
    back,
    busy,
    error,
    atPluggy,
    bank,
    name: bankName(bank),
    /** Part of the name of a bank. */
    typed,
    setTyped,
    choose(chosen: ChosenBank) {
      setBank(chosen);
      setItemId("");
      clear();
      go("id");
    },
    itemId,
    setItemId(value: string) {
      setItemId(value);
      clear();
    },
    submitItem() {
      if (busy || !itemId.trim()) return;
      const item = itemIdIn(itemId);
      if (item) void run(() => link(item));
      else setError(t("idIncomplete"));
    },
    retry: () => void run(() => bring(id)),
    question,
    answers,
    /** Nothing else is asked once the days of this card are known. */
    lastQuestion:
      !!question &&
      !!preview &&
      !nextQuestion(preview, {
        ...answers,
        days: {
          ...answers.days,
          [question.resource.externalId]: { closingDay: 1, dueDay: 1 },
        },
      }),
    answer(said: ImportAnswers) {
      if (!preview) return;
      setAnswers(said);
      const next = nextQuestion(preview, said);
      if (next) {
        setTrail([...trail, next.key]);
        go("question");
      } else void run(() => send(id, preview, said));
    },
    result,
    issues: preview?.issues ?? [],
    arrival: preview && arrivalOf(preview),
    showLeftOut: () => go("leftOut"),
    /** Another bank, from the beginning; the one just added is already on the page. */
    another() {
      void onChanged();
      changed.current = false;
      setFirst("bank");
      setBank({ catalogId: null, name: "" });
      setTyped("");
      setItemId("");
      setId("");
      setPreview(null);
      setAnswers(noAnswers);
      setTrail([]);
      setResult(null);
      clear();
      go("bank");
    },
  };
}
export type ConnectFlowState = ReturnType<typeof useConnectFlow>;

export const issueReasons = {
  "missing-fields": "issueMissing",
  "possible-duplicate": "issueDuplicate",
  "manual-conflict": "issueConflict",
  "unsupported-movement": "issueUnsupported",
} as const;
