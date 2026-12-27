"use client";

import { useCallback, useLayoutEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { StepFrame } from "@/components/forms/step-frame";
import { Button } from "@/components/ui/button";
import { useFormDialog } from "@/components/ui/form-dialog-context";
import { Notice } from "@/components/ui/notice";
import type { ConnectionsView } from "../read-models/connections";
import { useFinanceRequest } from "./connection-requests";
import { KeysForm } from "./keys-form";
import { PluggyLink } from "./pluggy-link";

export type KeysStep = "view" | "change" | "remove";

/** The person's Pluggy keys: how they are, another pair, or none. The secret never comes back. */
export function KeysDialog({
  view: { keys, connections },
  start,
  onChanged,
}: {
  view: ConnectionsView;
  start: KeysStep;
  onChanged: () => Promise<unknown>;
}) {
  const t = useTranslations("Connections");
  const dialog = useFormDialog();
  const request = useFinanceRequest();
  const [step, setStep] = useState(start);
  const [direction, setDirection] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const count = connections.filter(({ status }) => status !== "revoked").length;
  const depth = step === start ? 0 : 1;
  const go = (next: KeysStep) => {
    setDirection(1);
    setStep(next);
  };
  const back = useCallback(() => {
    setDirection(-1);
    setError("");
    setStep("view");
  }, []);
  const setFlow = dialog?.setFlow;
  useLayoutEffect(() => {
    setFlow?.({ depth, back });
  }, [setFlow, depth, back]);
  useLayoutEffect(() => () => setFlow?.(null), [setFlow]);
  const flow = {
    step,
    direction,
    depth,
    resumed: false,
    back,
    restart: () => {},
  };

  async function remove() {
    if (busy) return;
    setBusy(true);
    dialog?.setPending(true);
    setError("");
    try {
      await request("/keys", "DELETE");
      await onChanged();
      dialog?.complete(t("keysRemoved"));
    } catch {
      setError(t("requestError"));
    } finally {
      setBusy(false);
      dialog?.setPending(false);
    }
  }

  if (step === "change")
    return (
      <StepFrame flow={flow} title={t(keys ? "newKeys" : "pasteKeys")}>
        <p className="-mt-2 mb-4 text-[15px] leading-6 text-muted-foreground">
          {t(keys ? "newKeysNote" : "pasteKeysNote")}
        </p>
        <KeysForm
          wide
          onBusy={dialog?.setPending}
          onSaved={async () => {
            await onChanged();
            dialog?.complete(t("keysSaved"));
          }}
        />
        <PluggyLink className="mt-2.5 w-full" />
      </StepFrame>
    );

  if (step === "remove")
    return (
      <StepFrame flow={flow} title={t("removeKeysTitle")}>
        <p className="-mt-2 mb-4 text-[15px] leading-6 text-muted-foreground">
          {t("removeKeysNote", { count })}
        </p>
        {error && (
          <Notice tone="danger" role="alert" className="mb-4">
            {error}
          </Notice>
        )}
        <div className="action-row flex flex-wrap justify-end gap-2">
          <Button variant="outline" disabled={busy} onClick={back}>
            {t("keep")}
          </Button>
          <Button
            variant="danger"
            disabled={busy}
            aria-busy={busy}
            onClick={() => void remove()}
          >
            {t("removeKeys")}
          </Button>
        </div>
      </StepFrame>
    );

  const facts = [
    ["Client ID", t("endsIn", { end: keys?.hint ?? "" })],
    ["Client Secret", t("secretKept")],
    [t("banksUsing"), String(count)],
  ];
  return (
    <StepFrame
      flow={flow}
      title={t(keys?.refusedAt ? "refusedTitle" : "keysWorking")}
    >
      <dl className="divide-y divide-divider">
        {facts.map(([label, value]) => (
          <div
            key={label}
            className="flex min-h-13 flex-wrap items-center justify-between gap-x-3 py-2 text-[15px] leading-5"
          >
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-medium">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="action-row mt-4 flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={() => go("remove")}>
          {t("remove")}
        </Button>
        <Button onClick={() => go("change")}>{t("changeKeys")}</Button>
      </div>
    </StepFrame>
  );
}
