"use client";

import {
  useId,
  useLayoutEffect,
  useRef,
  type FormEvent,
  type ReactNode,
} from "react";
import { useTranslations } from "next-intl";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useFormDialog } from "@/components/ui/form-dialog-context";
import { HelpPopover } from "@/components/ui/help-popover";
import { play, switchKeyframes } from "@/lib/motion";
import { cn } from "@/lib/utils";

/**
 * The step on the screen: one question and its answer. When the step changes, its content comes in
 * from the side it belongs to and the focus goes to the field, or to the question when the answer
 * is a tap, so a screen reader hears what is asked.
 */
export function StepFrame({
  flow,
  title,
  help,
  mark,
  large = !mark,
  note,
  lead,
  growing = false,
  children,
}: {
  flow: {
    step: string;
    direction: number;
    depth: number;
    resumed: boolean;
    backInFooter?: boolean;
    back: () => void;
    restart: () => void;
  };
  title: string;
  help?: string;
  /** What the answers made so far, before the title: a logo and a short line under it. */
  mark?: ReactNode;
  /** The title keeps its size beside a mark, where it is the question and not a name. */
  large?: boolean;
  note?: string;
  /** Stays in place above the question, such as the figure being built. */
  lead?: ReactNode;
  /** `lead` grows with each answer: a question it pushed out of sight is scrolled to. */
  growing?: boolean;
  children: ReactNode;
}) {
  const t = useTranslations("Steps");
  const dialog = useFormDialog();
  const id = useId();
  const content = useRef<HTMLDivElement>(null);
  const shown = useRef<string | null>(null);
  const { step, direction } = flow;
  useLayoutEffect(() => {
    const before = shown.current;
    shown.current = step;
    const element = content.current;
    if (!element || before === step) return;
    const body = dialog?.container?.querySelector("[data-dialog-body]");
    if (growing && body) {
      body.scrollTop = 0;
      const room = body.getBoundingClientRect();
      const { top, bottom } = element.getBoundingClientRect();
      // The whole question when it fits; its title at the top when it does not.
      body.scrollTop = Math.max(
        0,
        Math.min(bottom + 20 - room.bottom, top - 20 - room.top),
      );
    }
    if (before === null) return;
    play(element, switchKeyframes(direction), "enter", "enter");
    const target =
      element.querySelector<HTMLElement>("[data-step-focus]") ??
      element.querySelector<HTMLElement>("h3")!;
    target.focus({ preventScroll: true });
    if (target instanceof HTMLInputElement) target.select();
    if (!growing && body) body.scrollTop = 0;
  }, [step, direction, dialog, growing]);
  return (
    <div className="@container">
      {!dialog && flow.depth > 0 && !flow.backInFooter && (
        <Button
          variant="ghost"
          size="sm"
          className="mb-2 -ms-3"
          onClick={() => flow.back()}
        >
          <ArrowLeft aria-hidden="true" />
          {t("back")}
        </Button>
      )}
      {flow.resumed && (
        <p
          role="status"
          className="mb-4 flex flex-wrap items-center justify-between gap-x-3 rounded-lg bg-info-soft px-3 py-1 text-[13px] leading-5"
        >
          {t("resumed")}
          <Button variant="ghost" size="sm" onClick={flow.restart}>
            {t("restart")}
          </Button>
        </p>
      )}
      {lead}
      <div ref={content} role="group" aria-labelledby={id}>
        <div
          className={cn("mb-4 flex items-center", mark ? "gap-3" : "gap-1.5")}
        >
          {mark}
          <div className="min-w-0">
            <h3
              id={id}
              tabIndex={-1}
              data-dialog-initial-focus=""
              className={cn(
                "font-semibold text-balance outline-none",
                large
                  ? "text-xl leading-7 tracking-[-0.01em]"
                  : "text-base leading-5",
              )}
            >
              {title}
            </h3>
            {note && (
              <p className="text-[13px] leading-[1.125rem] text-muted-foreground">
                {note}
              </p>
            )}
          </div>
          {help && <HelpPopover label={title}>{help}</HelpPopover>}
        </div>
        {children}
      </div>
    </div>
  );
}

/** A typed answer: Enter or the button goes on. */
export function StepForm({
  onSubmit,
  action,
  quiet = false,
  pending = false,
  children,
}: {
  onSubmit: () => void;
  action: string;
  /** The button leaves the question out instead of answering it. */
  quiet?: boolean;
  pending?: boolean;
  children: ReactNode;
}) {
  return (
    <form
      noValidate
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      {children}
      <div className="mt-5 flex justify-end">
        <Button
          type="submit"
          variant={quiet ? "outline" : "default"}
          disabled={pending}
          aria-busy={pending}
        >
          {action}
        </Button>
      </div>
    </form>
  );
}
