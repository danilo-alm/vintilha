"use client";
import {
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { LoaderCircle, Pause, Play, RotateCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { HelpPopover } from "@/components/ui/help-popover";
import { Notice } from "@/components/ui/notice";
import { cn } from "@/lib/utils";
import { emailHistoryRetentionDays } from "@/modules/email/domain/policy";
import { adminRequest } from "./admin-request";

const send = (action: "pause" | "resume" | "retryFailed") =>
  adminRequest<{ changed: number }>("/api/admin/email", "POST", { action });

/**
 * What the queue has done and what can be done to it, data first. Each control shares its row with
 * the state it changes. The button stays focusable while working (`aria-disabled`), so finishing or
 * failing never drops the keyboard's position.
 */
export function EmailActivityPanel({
  paused,
  repeatableFailures,
  children,
}: {
  paused: boolean;
  repeatableFailures: number;
  children: ReactNode;
}) {
  const admin = useTranslations("Administration");
  const t = useTranslations("Administration.emailPanel");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [repeated, setRepeated] = useState("");
  const pauseButton = useRef<HTMLButtonElement>(null);
  const heading = useId();
  const title = t("activityTitle", { days: emailHistoryRetentionDays });

  // The repeat button goes away with its last failure. If it held the focus, keep it in this panel.
  const hadRepeatable = useRef(repeatableFailures > 0);
  useEffect(() => {
    if (
      hadRepeatable.current &&
      repeatableFailures === 0 &&
      (!document.activeElement || document.activeElement === document.body)
    )
      pauseButton.current?.focus({ preventScroll: true });
    hadRepeatable.current = repeatableFailures > 0;
  }, [repeatableFailures]);

  function togglePause() {
    if (pending) return;
    setError("");
    setRepeated("");
    setAnnouncement("");
    start(async () => {
      const result = await send(paused ? "resume" : "pause");
      if (!result.ok) {
        setError(admin("failure"));
        return;
      }
      setAnnouncement(t(paused ? "resumedAnnouncement" : "pausedAnnouncement"));
      start(() => router.refresh());
    });
  }

  return (
    <section aria-labelledby={heading} className="min-w-0">
      <Card className="flex h-full min-w-0 flex-col">
        <div className="flex items-center gap-1 px-4 pt-3.5 pb-3">
          <h2 id={heading} className="min-w-0 text-sm leading-5 font-semibold">
            {title}
          </h2>
          <HelpPopover label={title}>
            {t("activityHelp", { days: emailHistoryRetentionDays })}
          </HelpPopover>
        </div>
        <div className="flex-1 border-t border-divider px-4 py-3.5">
          {children}
        </div>
        <div className="divide-y divide-divider border-t border-divider">
          <div className="flex items-center justify-between gap-3 px-4 py-2.5">
            <Badge tone={paused ? "warning" : "neutral"}>
              {paused ? (
                <Pause aria-hidden="true" />
              ) : (
                <Play aria-hidden="true" />
              )}
              {t(paused ? "queuePaused" : "queueActive")}
            </Badge>
            <Button
              ref={pauseButton}
              variant="outline"
              size="sm"
              aria-busy={pending}
              aria-disabled={pending}
              className={cn(pending && "cursor-not-allowed opacity-60")}
              onClick={togglePause}
            >
              {pending ? (
                <LoaderCircle
                  aria-hidden="true"
                  className="animate-spin motion-reduce:animate-none"
                />
              ) : paused ? (
                <Play aria-hidden="true" />
              ) : (
                <Pause aria-hidden="true" />
              )}
              {pending
                ? t(paused ? "resuming" : "pausing")
                : t(paused ? "resume" : "pause")}
            </Button>
          </div>
          {repeatableFailures > 0 && (
            <div className="flex items-center justify-between gap-3 px-4 py-2.5">
              <p className="min-w-0 text-[13px] leading-5">
                {t("repeatable", { count: repeatableFailures })}
              </p>
              <ConfirmDialog<{ changed: number }>
                title={t("repeatTitle", { count: repeatableFailures })}
                description={t("repeatImpact")}
                confirmLabel={t("repeat")}
                triggerLabel={t("repeat")}
                triggerSize="sm"
                triggerIcon={<RotateCw aria-hidden="true" />}
                onConfirm={async () => {
                  setError("");
                  setRepeated("");
                  const result = await send("retryFailed");
                  return result.ok ? result.body : { error: admin("failure") };
                }}
                onComplete={({ changed }) => {
                  setRepeated(t("repeated", { count: changed }));
                  start(() => router.refresh());
                }}
              >
                {paused && (
                  <Notice tone="warning" role="note">
                    {t("repeatWhilePaused")}
                  </Notice>
                )}
              </ConfirmDialog>
            </div>
          )}
          {(error || repeated) && (
            <div className="px-4 py-2.5">
              {error ? (
                <Notice tone="danger" role="alert">
                  {error}
                </Notice>
              ) : (
                <Notice role="status">{repeated}</Notice>
              )}
            </div>
          )}
        </div>
        <p role="status" className="sr-only">
          {announcement}
        </p>
      </Card>
    </section>
  );
}
