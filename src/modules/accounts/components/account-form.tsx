"use client";
import { HelpPopover } from "@/components/ui/help-popover";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useHydrated } from "@/lib/use-hydrated";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { useLocale, useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { confirmWrite } from "@/lib/confirmed-write";
import { Select } from "@/components/ui/select";
import { InstitutionMark } from "@/components/financial/institution-identity";
import { Button } from "@/components/ui/button";
import { useFormDialog } from "@/components/ui/form-dialog";
import {
  accountTypes,
  type AccountType,
  type AccountView,
} from "../domain/account";
import { institutions } from "@/modules/institutions/catalog";
import {
  currencies,
  presentationCurrency,
  type CurrencyCode,
} from "@/modules/currencies/domain/fx";
import { currencyLabel } from "@/modules/currencies/components/format";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { todayInBrazil } from "@/lib/brazil-date";
import { normalizeAmount } from "@/modules/transactions/read-models/split-balance";
import { Checkbox } from "@/components/ui/checkbox";
import { fieldLabel } from "@/components/ui/field-styles";

type FormValues = {
  nickname: string;
  institutionId: string;
  type: AccountType;
  currency: CurrencyCode;
  maskedIdentifier: string;
  favorite: boolean;
  /** Only on creation: the balance today, recorded as the opening balance (D-28). */
  openingBalance: string;
};
/** Final digits only: the same shape the server accepts. */
const maskedIdentifierPattern = /^\d{2,6}(-[\dXx])?$/;
export function AccountForm({
  account,
  basePath,
  apiPath,
}: {
  account?: AccountView;
  basePath: string;
  apiPath: string;
}) {
  const t = useTranslations("PersistentAccounts");
  const extras = useTranslations("AccountsExtras");
  const locale = useLocale();
  const router = useRouter();
  const queryClient = useQueryClient();
  const dialog = useFormDialog();
  const ready = useHydrated();
  const [failure, setFailure] = useState<
    | "invalid"
    | "conflict"
    | "unauthenticated"
    | "unavailable"
    | "capacity"
    | null
  >(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const submitting = useRef(false);
  const requestId = useRef<string | null>(null);
  useEffect(() => {
    if (failure) errorRef.current?.focus();
  }, [failure]);
  const {
    register,
    control: formControl,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    defaultValues: {
      nickname: account?.nickname ?? "",
      institutionId: account?.institutionId ?? "",
      type: account?.type ?? "checking",
      currency: account?.currency ?? presentationCurrency,
      maskedIdentifier: account?.maskedIdentifier ?? "",
      favorite: account?.favorite ?? false,
      openingBalance: "",
    },
  });
  const chosenCurrency = useWatch({ control: formControl, name: "currency" });
  return (
    <form
      method="post"
      noValidate
      className="space-y-4"
      onSubmit={(event) => {
        void handleSubmit(async (values) => {
          if (submitting.current) return;
          submitting.current = true;
          dialog?.setPending(true);
          setFailure(null);
          try {
            requestId.current ??= crypto.randomUUID();
            const { openingBalance, ...identity } = values;
            const details = {
              ...identity,
              nickname: values.nickname.trim(),
              institutionId: values.institutionId || null,
              maskedIdentifier: values.maskedIdentifier.trim() || null,
              // The server rejects a change: movements are denominated in this currency.
              currency: account?.currency ?? values.currency,
            };
            const url = account
              ? `${apiPath}/accounts/${account.id}`
              : `${apiPath}/accounts`;
            const method = account ? "PATCH" : "POST";
            const body = account
              ? { action: "edit", version: account.version, details }
              : details;
            const response = await fetch(url, {
              method,
              headers: {
                "Content-Type": "application/json",
                ...(!account ? { "Idempotency-Key": requestId.current! } : {}),
              },
              body: JSON.stringify(body),
            });
            if (!response.ok) {
              setFailure(
                response.status === 409
                  ? "conflict"
                  : response.status === 401
                    ? "unauthenticated"
                    : response.status === 400
                      ? "invalid"
                      : response.status === 429
                        ? "capacity"
                        : "unavailable",
              );
              return;
            }
            const { account: saved, sync } = (await response.json()) as {
              account: AccountView;
              sync?: Parameters<typeof confirmWrite>[1];
            };
            await confirmWrite(queryClient, sync);
            // The account exists from here on: a balance that could not be saved is asked again on
            // its page, never by creating the account twice.
            let message = t("saved");
            if (!account && openingBalance.trim()) {
              const recorded = await fetch(
                `${apiPath}/accounts/${saved.id}/balance`,
                {
                  method: "PUT",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    version: null,
                    date: todayInBrazil(),
                    amount: normalizeAmount(openingBalance),
                    note: "",
                  }),
                },
              ).catch(() => null);
              if (recorded?.ok)
                await confirmWrite(
                  queryClient,
                  (await recorded.json().catch(() => null))?.sync,
                );
              else message = t("savedWithoutBalance");
            }
            dialog?.complete(message);
            if (!dialog?.preserveRoute)
              router.push(`${basePath}/accounts/${saved.id}`);
            router.refresh();
          } catch {
            setFailure("unavailable");
          } finally {
            submitting.current = false;
            dialog?.setPending(false);
          }
        })(event);
      }}
    >
      <fieldset disabled={!ready || isSubmitting} className="space-y-4">
        <legend className="sr-only">{t(account ? "edit" : "new")}</legend>
        <Field
          id="nickname"
          label={t("nickname")}
          help={
            <HelpPopover label={t("nickname")}>{t("nicknameHint")}</HelpPopover>
          }
          error={errors.nickname && t("nicknameError")}
        >
          <Input
            autoComplete="off"
            maxLength={80}
            aria-invalid={!!errors.nickname}

            {...register("nickname", {
              required: true,
              validate: (value) =>
                !!value.trim() && !/[\u0000-\u001f\u007f]/u.test(value),
            })}
          />
        </Field>
        <Field id="institution" label={t("institution")}>
          <Controller
            control={formControl}
            name="institutionId"
            render={({ field }) => (
              <Select
                name={field.name}
                ref={field.ref}
                value={field.value}
                onValueChange={field.onChange}
                onBlur={field.onBlur}
                options={[
                  { value: "", label: t("noInstitution") },
                  ...institutions.map((institution) => ({
                    value: institution.id,
                    label: institution.name,
                    icon: (
                      <InstitutionMark
                        size="xs"
                        accent={institution.accent}
                        secondaryAccent={institution.secondaryAccent}
                        logo={institution.logo}
                      />
                    ),
                  })),
                ]}
              />
            )}
          />
        </Field>
        <Field id="account-type" label={t("type")}>
          <Controller
            control={formControl}
            name="type"
            render={({ field }) => (
              <Select
                name={field.name}
                ref={field.ref}
                value={field.value}
                onValueChange={field.onChange}
                onBlur={field.onBlur}
                options={accountTypes.map((type) => ({
                  value: type,
                  label: t(type),
                }))}
              />
            )}
          />
        </Field>
        <Field
          id="account-identifier"
          label={extras("identifier")}
          help={
            <HelpPopover label={extras("identifier")}>
              {extras("identifierHint")}
            </HelpPopover>
          }
          error={errors.maskedIdentifier && extras("identifierError")}
        >
          <Input
            autoComplete="off"
            inputMode="text"
            maxLength={8}
            placeholder="1234-5"
            aria-invalid={!!errors.maskedIdentifier}

            {...register("maskedIdentifier", {
              validate: (value) =>
                !value.trim() || maskedIdentifierPattern.test(value.trim()),
            })}
          />
        </Field>
        {account ? (
          <div>
            <div className="flex items-center gap-1.5">
              <p className={fieldLabel}>{extras("currency")}</p>
              <HelpPopover label={extras("currency")}>
                {extras("currencyFixedHint")}
              </HelpPopover>
            </div>
            <p className="mt-1.5 text-sm">
              {currencyLabel(account.currency, locale)}
            </p>
          </div>
        ) : (
          <Field
            id="account-currency"
            label={extras("currency")}
            help={
              <HelpPopover label={extras("currency")}>
                {extras(
                  chosenCurrency === presentationCurrency
                    ? "currencyCreateHint"
                    : "currencyForeignHint",
                )}
              </HelpPopover>
            }
          >
            <Controller
              control={formControl}
              name="currency"
              render={({ field }) => (
                <Select
                  name={field.name}
                  ref={field.ref}
                  value={field.value}
                  onValueChange={field.onChange}
                  onBlur={field.onBlur}
                  options={currencies.map((code) => ({
                    value: code,
                    label: currencyLabel(code, locale),
                  }))}
                />
              )}
            />
          </Field>
        )}
        {!account && (
          <Field
            id="account-opening-balance"
            label={t("openingBalance", { currency: chosenCurrency })}
            hint={t("openingBalanceHint")}
          >
            <Controller
              control={formControl}
              name="openingBalance"
              render={({ field }) => (
                <MoneyInput
                  allowNegative
                  ref={field.ref}
                  name={field.name}
                  value={field.value}
                  onValueChange={field.onChange}
                  onBlur={field.onBlur}
                  currency={chosenCurrency}
                  autoComplete="off"
                />
              )}
            />
          </Field>
        )}
        <Checkbox {...register("favorite")} label={t("favorite")} />
        <div ref={errorRef} tabIndex={-1}>
          {failure && (
            <div
              role="alert"
              className="rounded-lg bg-danger-soft p-3 text-[13px]"
            >
              <p className="text-danger">{t(failure)}</p>
              {failure === "unauthenticated" && (
                <Link
                  href={basePath === "/app" ? "/login" : "/"}
                  className="mt-1 inline-flex min-h-11 items-center font-medium text-primary hover:underline pointer-fine:min-h-6"
                >
                  {t("restart")}
                </Link>
              )}
              {failure === "conflict" && (
                <Link
                  href={
                    account
                      ? `${basePath}/accounts/${account.id}`
                      : `${basePath}/accounts`
                  }
                  className="mt-1 inline-flex min-h-11 items-center font-medium text-primary hover:underline pointer-fine:min-h-6"
                >
                  {t("reviewLatest")}
                </Link>
              )}
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-divider pt-4">
          {dialog ? (
            <Button
              variant="outline"
              onClick={dialog.close}
              disabled={isSubmitting}
            >
              {t("cancel")}
            </Button>
          ) : (
            <Button asChild variant="outline">
              <Link
                href={
                  account
                    ? `${basePath}/accounts/${account.id}`
                    : `${basePath}/accounts`
                }
              >
                {t("cancel")}
              </Link>
            </Button>
          )}
          <Button
            type="submit"
            disabled={isSubmitting}
            aria-busy={isSubmitting}
          >
            {t(isSubmitting ? "saving" : "save")}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
