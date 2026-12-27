"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { PasteInput } from "@/components/ui/paste-input";
import { cn } from "@/lib/utils";
import { useKeysForm } from "../use-keys-form";
import { useFinanceRequest } from "./connection-requests";

/** The pair is checked with Pluggy before it is kept. */
export function KeysForm({
  wide = false,
  onSaved,
  onBusy,
}: {
  /** The button takes the whole line, in a dialog. */
  wide?: boolean;
  onSaved: () => void | Promise<unknown>;
  onBusy?: (busy: boolean) => void;
}) {
  const t = useTranslations("Connections");
  const form = useKeysForm(useFinanceRequest(), onSaved);
  async function submit() {
    onBusy?.(true);
    try {
      await form.save();
    } finally {
      onBusy?.(false);
    }
  }
  return (
    <form
      noValidate
      className="@container"
      onSubmit={(event) => {
        event.preventDefault();
        if (form.ready) void submit();
      }}
    >
      <fieldset disabled={form.busy} className="grid min-w-0 gap-3.5">
        <legend className="sr-only">{t("keys")}</legend>
        <div className="grid gap-3.5 @lg:grid-cols-2">
          {/* The names Pluggy gives them, the same in every language. */}
          <Field label="Client ID">
            <PasteInput
              label="Client ID"
              value={form.clientId}
              onValue={form.setClientId}
              invalid={form.refused}
              required
            />
          </Field>
          <Field label="Client Secret">
            <PasteInput
              label="Client Secret"
              value={form.clientSecret}
              onValue={form.setClientSecret}
              secret
              invalid={form.refused}
              required
            />
          </Field>
        </div>
        {form.error && (
          <Notice tone="danger" role="alert">
            {form.error}
          </Notice>
        )}
        <Button
          type="submit"
          className={cn(!wide && "justify-self-start")}
          disabled={!form.ready || form.busy}
          aria-busy={form.busy}
        >
          {t(form.busy ? "checking" : "saveKeys")}
        </Button>
      </fieldset>
    </form>
  );
}
