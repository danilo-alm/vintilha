"use client";
import { MoneyInput } from "@/components/ui/money-input";
import { HelpPopover } from "@/components/ui/help-popover";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useHydrated } from "@/lib/use-hydrated";
import { useTranslations } from "next-intl";
import { InstitutionMark } from "@/components/financial/institution-identity";
import { Button } from "@/components/ui/button";
import { useFormDialog } from "@/components/ui/form-dialog";
import { Select } from "@/components/ui/select";
import { institutions } from "@/modules/institutions/catalog";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";
import { cardBrands, currentCycle, type Card } from "../domain/card";
import { TermsReview, useTermsPreview } from "./terms-review";
import { Input } from "@/components/ui/input";
import { Field as FormField } from "@/components/ui/field";
import { focusFirstInvalid } from "@/lib/focus-first-invalid";

const validDay = (value: string) =>
  /^\d{1,2}$/.test(value.trim()) && Number(value) >= 1 && Number(value) <= 31;

export function CardForm({
  card,
  accounts,
  cycles = [],
  today,
}: {
  card?: Omit<Card, "connectionReference" | "connectionImports">;
  accounts: { id: string; nickname: string }[];
  /** Known invoices of the card, offered as the starting point of new closing or due days. */
  cycles?: readonly string[];
  today?: string;
}) {
  const t = useTranslations("Cards");
  const extras = useTranslations("CardsExtras");
  const router = useRouter();
  const dialog = useFormDialog();
  const { pending, error, send } = useMutation();
  const ready = useHydrated();
  const [nickname, setNickname] = useState(card?.nickname ?? "");
  const [institutionId, setInstitutionId] = useState(card?.institutionId ?? "");
  const [last4, setLast4] = useState(card?.last4 ?? "");
  const [product, setProduct] = useState(card?.product ?? "");
  const [closingDay, setClosingDay] = useState(String(card?.closingDay ?? ""));
  const [dueDay, setDueDay] = useState(String(card?.dueDay ?? ""));
  const [limit, setLimit] = useState(card?.creditLimit ?? "");
  const [payAccountId, setPayAccountId] = useState(card?.payAccountId ?? "");
  const [brand, setBrand] = useState<string>(card?.brand ?? "");
  const [invalid, setInvalid] = useState<string[]>([]);
  const current = card && today ? currentCycle(card, today) : null;
  const [fromCycle, setFromCycle] = useState(current ?? "");
  const daysChanged =
    Boolean(card && current) &&
    validDay(closingDay) &&
    validDay(dueDay) &&
    (Number(closingDay) !== card?.closingDay ||
      Number(dueDay) !== card?.dueDay);
  const preview = useTermsPreview(
    card?.id ?? "",
    daysChanged
      ? {
          closingDay: Number(closingDay),
          dueDay: Number(dueDay),
          fromCycle,
        }
      : null,
  );
  return (
    <form
      noValidate
      className="@container space-y-4"
      onSubmit={async (event) => {
        event.preventDefault();
        const normalizedLimit = limit.trim().replace(",", ".");
        const problems = [
          !nickname.trim() && "nickname",
          !/^\d{4}$/.test(last4) && last4 !== "" && "last4",
          !(Number(closingDay) >= 1 && Number(closingDay) <= 31) &&
            "closingDay",
          !(Number(dueDay) >= 1 && Number(dueDay) <= 31) && "dueDay",
          normalizedLimit !== "" &&
            !/^(0|[1-9]\d{0,11})(\.\d{1,2})?$/.test(normalizedLimit) &&
            "limit",
          daysChanged && !preview.invoices && "preview",
        ].filter(Boolean) as string[];
        setInvalid(problems);
        if (problems.length) {
          focusFirstInvalid(event.currentTarget);
          return;
        }
        const details = {
          nickname: nickname.trim(),
          institutionId: institutionId || null,
          last4: last4 || null,
          product: product.trim(),
          closingDay: Number(closingDay),
          dueDay: Number(dueDay),
          creditLimit: normalizedLimit || null,
          payAccountId: payAccountId || null,
          currency: "BRL",
          brand: brand ? (brand as (typeof cardBrands)[number]) : null,
        };
        const result = card
          ? await send(`/api/cards/${card.id}`, "PATCH", {
              action: "edit",
              version: card.version,
              details,
              ...(daysChanged ? { effectiveFromCycle: fromCycle } : {}),
            })
          : await send("/api/cards", "POST", details);
        if (result) {
          dialog?.complete(t("saved"));
          if (!dialog?.preserveRoute)
            router.push(`/app/cards/${result.card.id}`);
          router.refresh();
        }
      }}
    >
      <fieldset disabled={!ready || pending} className="space-y-4">
        <legend className="sr-only">{t(card ? "edit" : "new")}</legend>
        <Field
          id="card-nickname"
          label={t("nickname")}
          bad={invalid.includes("nickname")}
          error={t("nicknameError")}
        >
          <Input
            id="card-nickname"
            maxLength={80}
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            aria-invalid={invalid.includes("nickname")}
          />
        </Field>
        <div className="grid gap-4 @md:grid-cols-2">
          <Field id="card-institution" label={t("institution")}>
            <Select
              value={institutionId}
              onValueChange={setInstitutionId}
              options={[
                { value: "", label: t("noInstitution") },
                ...institutions.map((i) => ({
                  value: i.id,
                  label: i.name,
                  icon: (
                    <InstitutionMark
                      size="xs"
                      accent={i.accent}
                      secondaryAccent={i.secondaryAccent}
                      logo={i.logo}
                    />
                  ),
                })),
              ]}
            />
          </Field>
          <Field id="card-brand" label={extras("brand")}>
            <Select
              value={brand}
              onValueChange={setBrand}
              options={[
                { value: "", label: t("none") },
                ...cardBrands.map((item) => ({
                  value: item,
                  label: extras(`brand_${item}`),
                })),
              ]}
            />
          </Field>
        </div>
        <div className="grid gap-4 @md:grid-cols-2">
          <Field
            id="card-last4"
            label={t("last4")}
            hint={t("last4Hint")}
            bad={invalid.includes("last4")}
            error={t("last4Error")}
          >
            <Input
              id="card-last4"
              inputMode="numeric"
              maxLength={4}
              value={last4}
              onChange={(e) => setLast4(e.target.value)}
              aria-invalid={invalid.includes("last4")}
            />
          </Field>
          <Field id="card-product" label={t("product")}>
            <Input
              id="card-product"
              maxLength={80}
              value={product}
              onChange={(e) => setProduct(e.target.value)}
            />
          </Field>
          <Field
            id="card-closing"
            label={t("closingDay")}
            hint={t("dayHint")}
            bad={invalid.includes("closingDay")}
            error={t("dayError")}
          >
            <Input
              id="card-closing"
              inputMode="numeric"
              value={closingDay}
              onChange={(e) => setClosingDay(e.target.value)}
              aria-invalid={invalid.includes("closingDay")}
            />
          </Field>
          <Field
            id="card-due"
            label={t("dueDay")}
            bad={invalid.includes("dueDay")}
            error={t("dayError")}
          >
            <Input
              id="card-due"
              inputMode="numeric"
              value={dueDay}
              onChange={(e) => setDueDay(e.target.value)}
              aria-invalid={invalid.includes("dueDay")}
            />
          </Field>
        </div>
        {daysChanged && current && (
          <TermsReview
            cycles={cycles}
            current={current}
            fromCycle={fromCycle}
            onFromCycle={setFromCycle}
            invoices={preview.invoices}
            failed={preview.failed}
            retry={preview.retry}
            blocked={invalid.includes("preview")}
          />
        )}
        <Field
          id="card-limit"
          label={t("limit")}
          hint={t("limitHint")}
          bad={invalid.includes("limit")}
          error={t("limitError")}
        >
          <MoneyInput
            currency="BRL"
            id="card-limit"
            value={limit}
            onValueChange={setLimit}
            aria-invalid={invalid.includes("limit")}
          />
        </Field>
        <Field id="card-pay-account" label={t("payAccount")}>
          <Select
            value={payAccountId}
            onValueChange={setPayAccountId}
            options={[
              { value: "", label: t("none") },
              ...accounts.map((a) => ({ value: a.id, label: a.nickname })),
            ]}
          />
        </Field>
        <MutationError error={error} reviewHref="/app/cards" />
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-divider pt-4">
          {dialog ? (
            <Button variant="outline" onClick={dialog.close} disabled={pending}>
              {t("cancel")}
            </Button>
          ) : (
            <Button asChild variant="outline">
              <Link href={card ? `/app/cards/${card.id}` : "/app/cards"}>
                {t("cancel")}
              </Link>
            </Button>
          )}
          <Button type="submit" aria-busy={pending}>
            {t(pending ? "saving" : "save")}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
function Field({
  id,
  label,
  hint,
  error,
  bad,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  bad?: boolean;
  children: React.ReactNode;
}) {
  return (
    <FormField
      id={id}
      label={label}
      help={hint && <HelpPopover label={label}>{hint}</HelpPopover>}
      error={bad && error}
    >
      {children}
    </FormField>
  );
}
