"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  ArrowDown,
  ArrowUp,
  FileText,
  LoaderCircle,
  RotateCcw,
  UserRound,
} from "lucide-react";
import { AssistantIcon } from "@/components/icons";
import { useFinancialPrivacy } from "@/components/financial/privacy-provider";
import { Button } from "@/components/ui/button";
import { HelpPopover } from "@/components/ui/help-popover";
import { Notice } from "@/components/ui/notice";
import { EmptyState } from "@/components/ui/empty-state";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type { AssistantAnswer } from "@/modules/connectors/ports";
import styles from "./assistant-conversation.module.css";
import { useServiceOffered } from "@/lib/service-availability";

type ServiceState = "checking" | "available" | "unavailable" | "error";
type Turn = {
  id: number;
  question: string;
  state: "pending" | "answered" | "error" | "unavailable";
  answer?: AssistantAnswer;
};

// Provider text is plain text. Evidence can only navigate within the private application.
function readAnswer(value: unknown): AssistantAnswer {
  const answer = (value as { answer?: AssistantAnswer } | null)?.answer;
  if (
    !answer ||
    typeof answer.text !== "string" ||
    !answer.text.trim() ||
    !Array.isArray(answer.evidence) ||
    !Array.isArray(answer.hypotheses) ||
    !answer.hypotheses.every((item) => typeof item === "string") ||
    !answer.evidence.every(
      (item) =>
        item &&
        typeof item.label === "string" &&
        typeof item.href === "string" &&
        /^\/app(?:[/?#]|$)/u.test(item.href) &&
        !/[\\\s\u0000-\u001f]/u.test(item.href) &&
        /^\/app(?:\/|$)/u.test(
          new URL(item.href, "https://internal.invalid").pathname,
        ),
    )
  )
    throw new Error("Invalid assistant response");
  return answer;
}

/** Conversation stays in page memory; no messages or drafts are stored in the browser. */
export function AssistantConversation() {
  const t = useTranslations("Assistant");
  const { hidden } = useFinancialPrivacy();
  const offered = useServiceOffered("ai");
  const id = useId();
  const [service, setService] = useState<ServiceState>(
    offered ? "checking" : "unavailable",
  );
  const [statusAttempt, setStatusAttempt] = useState(0);
  const [draft, setDraft] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [pending, setPending] = useState(false);
  const [followLatest, setFollowLatest] = useState(true);
  const root = useRef<HTMLDivElement>(null);
  const timeline = useRef<HTMLDivElement>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const composer = useRef<HTMLFormElement>(null);
  const nextId = useRef(0);
  const inFlight = useRef(false);
  const mounted = useRef(false);
  const request = useRef<AbortController | null>(null);
  const following = useRef(true);

  useEffect(() => {
    mounted.current = true;
    const container = root.current;
    if (!container) return;
    const resize = () => {
      const viewport = window.visualViewport;
      // An open keyboard covers the bottom navigation; otherwise the page ends where it starts.
      const navigation =
        document.querySelector<HTMLElement>("[data-bottom-navigation]")
          ?.offsetHeight ?? 0;
      const bottom = Math.min(
        (viewport?.height ?? window.innerHeight) + (viewport?.offsetTop ?? 0),
        window.innerHeight - navigation,
      );
      const space =
        parseFloat(
          getComputedStyle(container).getPropertyValue("--bottom-space"),
        ) * parseFloat(getComputedStyle(document.documentElement).fontSize);
      const available = bottom - container.getBoundingClientRect().top - space;
      container.dataset.compact = String(available < 360);
      const minimumHeight = Math.min(
        160,
        (viewport?.height ?? window.innerHeight) * 0.4,
      );
      container.style.setProperty(
        "--assistant-height",
        `${Math.max(minimumHeight, available)}px`,
      );
      container.style.setProperty(
        "--assistant-editor-height",
        `${Math.max(64, Math.min(160, available / 3))}px`,
      );
      if (following.current && timeline.current)
        timeline.current.scrollTop = timeline.current.scrollHeight;
    };
    resize();
    window.addEventListener("resize", resize);
    window.visualViewport?.addEventListener("resize", resize);
    window.visualViewport?.addEventListener("scroll", resize);
    return () => {
      mounted.current = false;
      request.current?.abort();
      window.removeEventListener("resize", resize);
      window.visualViewport?.removeEventListener("resize", resize);
      window.visualViewport?.removeEventListener("scroll", resize);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);
    let active = true;
    async function check() {
      try {
        const response = await fetch("/api/external/status", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Status unavailable");
        const status: unknown = await response.json();
        if (!status || typeof (status as { ai?: unknown }).ai !== "boolean")
          throw new Error("Invalid status");
        if (active)
          setService(
            (status as { ai: boolean }).ai ? "available" : "unavailable",
          );
      } catch {
        if (active) setService("error");
      } finally {
        clearTimeout(timeout);
      }
    }
    void check();
    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [statusAttempt]);

  useEffect(() => {
    const field = textarea.current;
    if (!field) return;
    field.style.height = "auto";
    field.style.height = `${Math.min(field.scrollHeight, 160)}px`;
  }, [draft]);

  useEffect(() => {
    const list = timeline.current;
    if (list && following.current) list.scrollTop = list.scrollHeight;
  }, [turns, draft]);

  async function send(question: string, retryId?: number) {
    const cleanQuestion = question.trim();
    if (
      inFlight.current ||
      service !== "available" ||
      !cleanQuestion ||
      question.length > 1000
    )
      return;
    inFlight.current = true;
    setPending(true);
    const turnId = retryId ?? nextId.current++;
    const turn: Turn = {
      id: turnId,
      question: cleanQuestion,
      state: "pending",
    };
    setTurns((items) =>
      retryId === undefined
        ? [...items, turn]
        : items.map((item) => (item.id === turnId ? turn : item)),
    );
    const controller = new AbortController();
    request.current = controller;
    const timeout = setTimeout(() => controller.abort(), 30_000);
    try {
      const response = await fetch("/api/external/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ question: cleanQuestion }),
        signal: controller.signal,
      });
      if (response.status === 503) {
        if (mounted.current) {
          setService("unavailable");
          setTurns((items) =>
            items.map((item) =>
              item.id === turnId ? { ...item, state: "unavailable" } : item,
            ),
          );
        }
        return;
      }
      if (!response.ok) throw new Error("Assistant request failed");
      const answer = readAnswer(await response.json());
      if (mounted.current) {
        setTurns((items) =>
          items.map((item) =>
            item.id === turnId ? { ...item, state: "answered", answer } : item,
          ),
        );
        setDraft((current) =>
          current.trim() === cleanQuestion ? "" : current,
        );
      }
    } catch {
      if (mounted.current)
        setTurns((items) =>
          items.map((item) =>
            item.id === turnId ? { ...item, state: "error" } : item,
          ),
        );
    } finally {
      clearTimeout(timeout);
      inFlight.current = false;
      if (mounted.current) {
        setPending(false);
        if (composer.current?.contains(document.activeElement))
          textarea.current?.focus({ preventScroll: true });
      }
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const last = turns.at(-1);
    const retry =
      last?.state === "error" && last.question === draft.trim()
        ? last.id
        : undefined;
    void send(draft, retry);
  }

  const latest = turns.at(-1);
  const announcement =
    latest?.state === "pending"
      ? t("sending")
      : latest?.state === "answered"
        ? t("responseReady")
        : latest?.state === "unavailable"
          ? t("unavailableReply")
          : "";

  return (
    <div
      ref={root}
      className={cn(
        styles.conversation,
        "mx-auto flex min-h-0 max-w-4xl flex-col",
      )}
    >
      <header className="mb-3 flex shrink-0 items-center gap-1">
        <h1 className="text-2xl leading-8 font-semibold tracking-tight">
          {t("title")}
        </h1>
        <HelpPopover label={t("title")}>{t("intro")}</HelpPopover>
      </header>
      {service === "unavailable" && turns.length > 0 && (
        <Notice role="note" className="mb-3 shrink-0">
          {t("offNote")}
        </Notice>
      )}
      {service === "unavailable" && turns.length === 0 && (
        <EmptyState
          icon={AssistantIcon}
          title={t("offTitle")}
          description={t("offNote")}
          action={
            <Button asChild>
              <Link href="/app/reports">{t("offAction")}</Link>
            </Button>
          }
        />
      )}
      {service === "checking" && (
        <p
          role="status"
          className="mb-3 flex shrink-0 items-center gap-2 text-xs text-muted-foreground"
        >
          <LoaderCircle
            aria-hidden="true"
            className="size-3.5 animate-spin motion-reduce:animate-none"
          />
          {t("checking")}
        </p>
      )}
      {service === "error" && (
        <div className="mb-3 shrink-0">
          <Notice tone="warning" role="alert">
            {t("statusError")}{" "}
            <button
              type="button"
              className="rounded font-medium underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              onClick={() => {
                setService("checking");
                setStatusAttempt((attempt) => attempt + 1);
              }}
            >
              {t("checkAgain")}
            </button>
          </Notice>
        </div>
      )}
      {(service !== "unavailable" || turns.length > 0) && (
        <div
          className={cn(
            styles.timelineFrame,
            "relative flex min-h-0 flex-1 flex-col",
          )}
        >
          <div
            ref={timeline}
            role="log"
            aria-live="off"
            aria-label={t("conversation")}
            tabIndex={0}
            data-assistant-messages=""
            onScroll={(event) => {
              const list = event.currentTarget;
              const close =
                list.scrollHeight - list.scrollTop - list.clientHeight < 64;
              following.current = close;
              setFollowLatest(close);
            }}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-xl px-1 py-4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:px-4"
          >
            {turns.length === 0 ? (
              <div className="flex min-h-full flex-col items-center justify-center px-4 py-6 text-center">
                <span className="mb-4 flex size-12 items-center justify-center rounded-xl bg-subtle text-foreground">
                  <AssistantIcon aria-hidden="true" className="size-6" />
                </span>
                <h2 className="max-w-md text-xl leading-7 font-semibold tracking-tight sm:text-2xl">
                  {t("emptyTitle")}
                </h2>
              </div>
            ) : (
              <ol className="space-y-7 pb-2">
                {turns.map((turn) => (
                  <li key={turn.id} className="motion-fade space-y-5">
                    <div
                      data-role="user"
                      className="ms-auto w-fit max-w-[90%] sm:max-w-[85%]"
                    >
                      <p className="mb-1.5 flex items-center justify-end gap-1.5 text-xs font-medium text-muted-foreground">
                        <UserRound aria-hidden="true" className="size-3.5" />
                        {t("you")}
                      </p>
                      <div className="rounded-xl rounded-se-sm bg-subtle px-4 py-3 text-sm leading-6 whitespace-pre-wrap [overflow-wrap:anywhere]">
                        {hidden ? t("hiddenMessage") : turn.question}
                      </div>
                    </div>
                    <div data-role="assistant" className="max-w-full sm:pe-8">
                      <p className="mb-2 flex items-center gap-2 text-xs font-semibold">
                        <span className="flex size-6 items-center justify-center rounded-lg bg-primary-soft text-primary">
                          <AssistantIcon
                            aria-hidden="true"
                            className="size-4"
                          />
                        </span>
                        {t("title")}
                      </p>
                      {turn.state === "pending" && (
                        <p className="flex items-center gap-2 text-sm text-muted-foreground">
                          <LoaderCircle
                            aria-hidden="true"
                            className="size-4 animate-spin motion-reduce:animate-none"
                          />
                          {t("sending")}
                        </p>
                      )}
                      {turn.state === "unavailable" && (
                        <p className="text-sm leading-6 text-muted-foreground">
                          {t("unavailableReply")}
                        </p>
                      )}
                      {turn.state === "error" && (
                        <div className="flex flex-wrap items-center gap-2">
                          <p
                            role="alert"
                            className="text-sm leading-6 text-danger"
                          >
                            {t("error")}
                          </p>
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={pending || service !== "available"}
                            onClick={() => void send(turn.question, turn.id)}
                          >
                            <RotateCcw aria-hidden="true" />
                            {t("retry")}
                          </Button>
                        </div>
                      )}
                      {turn.answer &&
                        (hidden ? (
                          <p className="text-sm text-muted-foreground">
                            {t("hiddenMessage")}
                          </p>
                        ) : (
                          <div className="space-y-4 text-sm leading-6 [overflow-wrap:anywhere]">
                            <p className="whitespace-pre-wrap">
                              {turn.answer.text}
                            </p>
                            {turn.answer.evidence.length > 0 && (
                              <div>
                                <h3 className="mb-1 text-xs font-semibold text-muted-foreground">
                                  {t("evidence")}
                                </h3>
                                <ul className="flex flex-wrap gap-2">
                                  {turn.answer.evidence.map((item, index) => (
                                    <li key={index}>
                                      <a
                                        href={item.href}
                                        className="inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-control border border-divider bg-card px-3 py-1.5 text-[13px] text-primary hover:bg-primary-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring pointer-fine:min-h-9"
                                      >
                                        <FileText
                                          aria-hidden="true"
                                          className="size-3.5 shrink-0"
                                        />
                                        {item.label}
                                      </a>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                            {turn.answer.hypotheses.length > 0 && (
                              <div className="rounded-lg bg-warning-soft px-3 py-2">
                                <h3 className="mb-1 text-xs font-semibold text-warning">
                                  {t("hypotheses")}
                                </h3>
                                <ul className="list-disc space-y-1 ps-4">
                                  {turn.answer.hypotheses.map((item, index) => (
                                    <li key={index}>{item}</li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </div>
                        ))}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
          {!followLatest && (
            <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
              <Button
                variant="outline"
                size="sm"
                className="pointer-events-auto"
                onClick={() => {
                  const list = timeline.current;
                  if (list) list.scrollTop = list.scrollHeight;
                  following.current = true;
                  setFollowLatest(true);
                }}
              >
                <ArrowDown aria-hidden="true" />
                {t("latest")}
              </Button>
            </div>
          )}
        </div>
      )}
      {service !== "unavailable" && (
        <form
          ref={composer}
          onSubmit={submit}
          aria-label={t("question")}
          className={cn(
            styles.composer,
            "mt-3 shrink-0 rounded-xl border border-input bg-card p-3 sm:p-4",
          )}
        >
          <label htmlFor={`${id}-question`} className="sr-only">
            {t("question")}
          </label>
          <Textarea
            ref={textarea}
            id={`${id}-question`}
            name="question"
            rows={2}
            maxLength={1000}
            value={draft}
            readOnly={pending}
            placeholder={t("placeholder")}
            aria-describedby={`${id}-limit`}
            className={cn(
              styles.editor,
              "max-h-[var(--assistant-editor-height,10rem)] min-h-16 resize-none border-0 bg-transparent px-0 py-1 shadow-none hover:border-transparent read-only:bg-transparent",
            )}
            onChange={(event) => setDraft(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (
                event.key === "Enter" &&
                !event.shiftKey &&
                !event.nativeEvent.isComposing &&
                event.nativeEvent.keyCode !== 229
              ) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
          />
          <div
            className={cn(
              styles.composerActions,
              "mt-2 flex items-center justify-between gap-3",
            )}
          >
            <div className={cn(styles.composerMeta, "flex items-center gap-2")}>
              <HelpPopover label={t("question")}>
                {t("composerHelp")}
              </HelpPopover>
              <span
                id={`${id}-limit`}
                className={cn(
                  styles.composerCounter,
                  "text-xs text-muted-foreground tabular-nums",
                )}
              >
                {t("characters", { count: draft.length, limit: 1000 })}
              </span>
            </div>
            <Button
              type="submit"
              size="icon"
              className="rounded-full"
              aria-label={pending ? t("sending") : t("send")}
              disabled={pending || service !== "available" || !draft.trim()}
            >
              <span className="sr-only">
                {pending ? t("sending") : t("send")}
              </span>
              {pending ? (
                <LoaderCircle
                  aria-hidden="true"
                  className="animate-spin motion-reduce:animate-none"
                />
              ) : (
                <ArrowUp aria-hidden="true" />
              )}
            </Button>
          </div>
        </form>
      )}
      <p
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      >
        {announcement}
      </p>
    </div>
  );
}
