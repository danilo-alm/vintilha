"use client";
import { MoneyInput } from "@/components/ui/money-input";
import { HelpPopover } from "@/components/ui/help-popover";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { InstitutionMark } from "@/components/financial/institution-identity";
import { Button } from "@/components/ui/button";
import { FormDialogCancel, useFormDialog } from "@/components/ui/form-dialog";
import { Notice } from "@/components/ui/notice";
import { Select } from "@/components/ui/select";
import { useHydrated } from "@/lib/use-hydrated";
import type { AccountView } from "@/modules/accounts/domain/account";
import { findInstitution } from "@/modules/institutions/catalog";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";
import { Field, FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { DateField } from "@/components/ui/date-field";
import { focusFirstInvalid } from "@/lib/focus-first-invalid";
import { accountIcon } from "@/modules/accounts/components/account-type-icon";

/** Starts a conference of one account and period against the balance the bank shows. */
export function StartReconciliationForm({
  accounts,
  withoutReference,
  initialAccountId,
  defaultFrom,
  defaultTo,
}: {
  accounts: AccountView[];
  /** Accounts that cannot have a calculated balance yet, flagged before starting. */
  withoutReference: string[];
  initialAccountId?: string;
  defaultFrom: string;
  defaultTo: string;
}) {
  const t = useTranslations("Reconciliation");
  const router = useRouter();
  const dialog = useFormDialog();
  const ready = useHydrated();
  const { pending, error, send } = useMutation();
  const [accountId, setAccountId] = useState(
    accounts.find((account) => account.id === initialAccountId)?.id ??
      accounts[0]?.id ??
      "",
  );
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(defaultTo);
  const [balance, setBalance] = useState("");
  const [note, setNote] = useState("");
  const [invalid, setInvalid] = useState<"period" | "balance" | null>(null);
  const [requestId] = useState(() => crypto.randomUUID());
  const account = accounts.find((item) => item.id === accountId);
  return (
    <form
      noValidate
      className="space-y-3.5"
      onSubmit={async (event) => {
        event.preventDefault();
        if (!from || !to || from > to) {
          setInvalid("period");
          focusFirstInvalid(event.currentTarget);
          return;
        }
        const normalized = balance.trim().replace(/\s/g, "").replace(",", ".");
        if (!/^-?(0|[1-9]\d{0,11})(\.\d{1,2})?$/.test(normalized)) {
          setInvalid("balance");
          focusFirstInvalid(event.currentTarget);
          return;
        }
        setInvalid(null);
        const saved = await send("/api/reconciliations", "POST", {
          requestId,
          accountId,
          from,
          to,
          statementBalance: normalized,
          note: note.trim(),
        });
        if (saved) {
          dialog?.complete();
          router.push(`/app/reconciliation/${saved.reconciliation.id}`);
        }
      }}
    >
      <fieldset disabled={!ready || pending} className="min-w-0 space-y-3.5">
        <legend className="sr-only">{t("start")}</legend>
        <Field id="reconciliation-account" label={t("account")}>
          <Select
            value={accountId}
            onValueChange={setAccountId}
            options={accounts.map((item) => {
              const institution = findInstitution(item.institutionId);
              return {
                value: item.id,
                label: item.maskedIdentifier
                  ? `${item.nickname} (${item.maskedIdentifier})`
                  : item.nickname,
                icon: (
                  <InstitutionMark
                    size="xs"
                    accent={institution?.accent}
                    secondaryAccent={institution?.secondaryAccent}
                    logo={institution?.logo}
                    icon={accountIcon(item)}
                  />
                ),
              };
            })}
          />
        </Field>
        {withoutReference.includes(accountId) && (
          <Notice tone="warning" role="note">
            {t("startNoReference")}
          </Notice>
        )}
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Field id="reconciliation-from" label={t("from")}>
            <DateField
              required
              value={from}
              aria-invalid={invalid === "period"}
              onChange={(event) => setFrom(event.target.value)}
            />
          </Field>
          <Field id="reconciliation-to" label={t("to")}>
            <DateField
              required
              value={to}
              aria-invalid={invalid === "period"}
              aria-describedby={
                invalid === "period" ? "reconciliation-period-error" : undefined
              }
              onChange={(event) => setTo(event.target.value)}
            />
          </Field>
        </div>
        {invalid === "period" && (
          <FieldError id="reconciliation-period-error" className="-mt-2">
            {t("periodError")}
          </FieldError>
        )}
        <Field
          id="reconciliation-balance"
          label={t("statementBalance", {
            currency: account?.currency ?? "BRL",
          })}
          help={
            <HelpPopover
              label={t("statementBalance", {
                currency: account?.currency ?? "BRL",
              })}
            >
              {t("balanceHint")}
            </HelpPopover>
          }
          error={invalid === "balance" && t("balanceError")}
        >
          <MoneyInput
            currency={account?.currency ?? "BRL"}
            allowNegative
            autoComplete="off"
            required
            value={balance}
            aria-invalid={invalid === "balance"}
            onValueChange={setBalance}
          />
        </Field>
        <Field id="reconciliation-note" label={t("note")}>
          <Input
            maxLength={300}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </Field>
        {error === "conflict" ? (
          <Notice tone="danger" role="alert">
            {t("startConflict")}
          </Notice>
        ) : (
          <MutationError error={error} reviewHref="/app/reconciliation" />
        )}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-divider pt-4">
          <FormDialogCancel />
          <Button type="submit" aria-busy={pending}>
            {t(pending ? "starting" : "startSubmit")}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
