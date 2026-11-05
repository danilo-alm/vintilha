"use client";
import { MoneyInput } from "@/components/ui/money-input";
import { HelpPopover } from "@/components/ui/help-popover";
import { useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useFormDialog } from "@/components/ui/form-dialog";
import { Notice } from "@/components/ui/notice";
import { Stat, StatGrid } from "@/components/ui/stat";
import { useHydrated } from "@/lib/use-hydrated";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";
import { Money } from "@/modules/transactions/domain/ledger";
import { addMonths, obligationCharges, obligationTypes } from "../domain/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { MonthField } from "@/components/ui/date-field";
import { RadioCard } from "@/components/ui/radio";

type ObligationType = (typeof obligationTypes)[number];
const money = (value: string) => {
  const normalized = value.trim().replace(/\s/g, "").replace(",", ".");
  return /^(0|[1-9]\d{0,11})(\.\d{1,2})?$/.test(normalized) &&
    new Money(normalized).gt(0)
    ? normalized
    : null;
};

/**
 * Invoice financing or revolving credit. Every figure comes from the issuer: the charges shown are
 * the difference between what will be paid and what was financed, never an estimated rate.
 */
export function ObligationForm({
  cardId,
  cycle,
  outstanding,
}: {
  cardId: string;
  cycle: string;
  outstanding: string;
}) {
  const t = useTranslations("CardsExtras");
  const cardsT = useTranslations("Cards");
  const format = useFormatter();
  const router = useRouter();
  const dialog = useFormDialog();
  const ready = useHydrated();
  const id = useId();
  const { pending, error, send } = useMutation();
  const requestId = useRef(crypto.randomUUID());
  const [type, setType] = useState<ObligationType>("invoice-installment");
  const [financed, setFinanced] = useState(outstanding);
  const [count, setCount] = useState("");
  const [installment, setInstallment] = useState("");
  const [first, setFirst] = useState(addMonths(cycle, 1));
  const [note, setNote] = useState("");
  const [problems, setProblems] = useState<string[]>([]);
  const revolving = type === "revolving";
  const financedValue = money(financed);
  const installmentValue = money(installment);
  const parsedCount = revolving ? 1 : Number(count);
  const validCount =
    Number.isInteger(parsedCount) && parsedCount >= 1 && parsedCount <= 48;
  const complete = financedValue && installmentValue && validCount;
  const charges = complete
    ? obligationCharges({
        financedAmount: financedValue,
        installments: parsedCount,
        installmentAmount: installmentValue,
      })
    : null;
  const total = complete
    ? new Money(installmentValue).times(parsedCount).toFixed(2)
    : null;
  const validFirst = /^\d{4}-(0[1-9]|1[0-2])$/.test(first) && first > cycle;
  const month = (value: string) =>
    format.dateTime(new Date(`${value}-15T12:00:00Z`), {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  const above = financedValue
    ? new Money(financedValue).gt(outstanding)
    : false;
  const has = (key: string) => problems.includes(key);
  return (
    <form
      noValidate
      className="@container grid gap-3.5"
      onSubmit={async (event) => {
        event.preventDefault();
        const bad = [
          (!financedValue || above) && "financed",
          !revolving && !validCount && "count",
          !installmentValue && "installment",
          !validFirst && "first",
        ].filter(Boolean) as string[];
        setProblems(bad);
        if (bad.length) return;
        const result = await send(`/api/cards/${cardId}/obligations`, "POST", {
          requestId: requestId.current,
          type,
          cycle,
          financedAmount: financedValue,
          installments: parsedCount,
          installmentAmount: installmentValue,
          firstCycle: first,
          note: note.trim(),
        });
        if (result) {
          requestId.current = crypto.randomUUID();
          dialog?.complete(t("obligationSaved"));
          router.refresh();
        }
      }}
    >
      <fieldset disabled={!ready || pending} className="contents">
        <legend className="sr-only">{t("obligationAction")}</legend>
        <div
          role="radiogroup"
          aria-label={t("obligationType")}
          className="grid gap-2 @md:grid-cols-2"
        >
          {obligationTypes.map((item) => (
            <div className="flex items-center gap-1.5" key={item}>
              <RadioCard
                className="flex-1"
                name={`${id}-type`}
                value={item}
                checked={type === item}
                onChange={() => {
                  setType(item);
                  setProblems([]);
                }}
                title={cardsT(`kind_${item}`)}
              />
              <HelpPopover label={cardsT(`kind_${item}`)}>
                {t(`obligationHint_${item}`)}
              </HelpPopover>
            </div>
          ))}
        </div>
        <div className="grid gap-3.5 @md:grid-cols-2">
          <Field
            id={`${id}-financed`}
            label={t(revolving ? "revolvingAmount" : "financedAmount")}
            help={
              <HelpPopover
                label={t(revolving ? "revolvingAmount" : "financedAmount")}
              >
                {t("financedHint")} <MoneyValue value={outstanding} />
              </HelpPopover>
            }
            error={
              has("financed") &&
              (!financedValue || above) &&
              t(above ? "financedAbove" : "financedError")
            }
          >
            <MoneyInput
              value={financed}
              aria-invalid={has("financed")}
              onValueChange={setFinanced}
            />
          </Field>
          {!revolving && (
            <Field
              id={`${id}-count`}
              label={cardsT("installments")}
              error={has("count") && !validCount && t("countError")}
            >
              <Input
                inputMode="numeric"
                value={count}
                aria-invalid={has("count")}
                onChange={(e) => setCount(e.target.value)}
              />
            </Field>
          )}
          <Field
            id={`${id}-installment`}
            label={t(revolving ? "revolvingTotal" : "installmentAmount")}
            error={
              has("installment") && !installmentValue && cardsT("amountError")
            }
          >
            <MoneyInput
              value={installment}
              aria-invalid={has("installment")}
              onValueChange={setInstallment}
            />
          </Field>
          <Field
            id={`${id}-first`}
            label={t(revolving ? "revolvingCycle" : "firstCycle")}
            error={has("first") && !validFirst && t("firstCycleError")}
          >
            <MonthField
              value={first}
              aria-invalid={has("first")}
              onChange={(e) => setFirst(e.target.value)}
            />
          </Field>
          <Field
            id={`${id}-note`}
            label={t("note")}
            className="min-w-0 @md:col-span-2"
          >
            <Input
              maxLength={160}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </Field>
        </div>
        <section
          aria-labelledby={`${id}-summary`}
          aria-live="polite"
          className="rounded-lg border border-divider bg-subtle/40 p-3"
        >
          <h3
            id={`${id}-summary`}
            className="text-[13px] leading-5 font-semibold"
          >
            {t("summaryTitle")}
          </h3>
          <StatGrid className="mt-2 grid-cols-3 [&_dd]:[overflow-wrap:anywhere]">
            <Stat label={t("summaryFinanced")}>
              <MoneyValue
                className="whitespace-normal!"
                value={
                  financedValue ? new Money(financedValue).toFixed(2) : null
                }
              />
            </Stat>
            <Stat label={t("summaryTotal")}>
              <MoneyValue className="whitespace-normal!" value={total} />
            </Stat>
            <Stat label={t("charges")}>
              <MoneyValue className="whitespace-normal!" value={charges} />
            </Stat>
          </StatGrid>
          <p className="mt-2 text-xs leading-4 text-muted-foreground">
            {complete && validFirst
              ? t(revolving ? "summaryRevolving" : "summaryPlan", {
                  count: parsedCount,
                  from: month(first),
                  to: month(addMonths(first, parsedCount - 1)),
                  origin: month(cycle),
                })
              : t("summaryEmpty")}
          </p>
          <p className="mt-1 text-xs leading-4 text-muted-foreground">
            {t("informedNote")}
          </p>
          {charges?.startsWith("-") && (
            <Notice tone="warning" role="note" className="mt-2">
              {t("chargesNegative")}
            </Notice>
          )}
        </section>
        <MutationError error={error} reviewHref={`/app/cards/${cardId}`} />
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-divider pt-4">
          {dialog && (
            <Button variant="outline" onClick={dialog.close} disabled={pending}>
              {cardsT("cancel")}
            </Button>
          )}
          <Button type="submit" aria-busy={pending}>
            {t(pending ? "saving" : "obligationConfirm")}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
