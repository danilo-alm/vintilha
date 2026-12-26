"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { FormDialog } from "@/components/ui/form-dialog";
import type { PayAccount } from "@/modules/cards/components/pay-accounts";
import { PaymentForm } from "@/modules/cards/components/payment-form";
import type { LabelIconKey } from "@/modules/transactions/domain/label-icon";
import type { AgendaLine } from "../read-models/agenda";
import { OccurrenceActions } from "./occurrence-actions";

export interface AgendaContext {
  today: string;
  /** Accounts that pay in BRL. */
  accounts: readonly PayAccount[];
  versionOf: (recurrenceId: string) => number;
  iconOf: (
    categoryId: string | null,
    kind: "income" | "expense",
  ) => LabelIconKey | "uncategorized";
}

/** Where the item lives, when it is not something the agenda itself changes. */
export const agendaHref = (item: AgendaLine) =>
  item.type === "goal-deadline"
    ? "/app/planning/goals"
    : item.type === "occurrence"
      ? null
      : `/app/cards/${item.refId}`;

/** What can be done with one date: pay the bill or the invoice, link, skip or change it. */
export function AgendaActions({
  item,
  context,
}: {
  item: AgendaLine;
  context: AgendaContext;
}) {
  const t = useTranslations("Cards");
  const planning = useTranslations("Planning");
  const format = useFormatter();
  const { today, accounts } = context;
  const longDay = (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), {
      dateStyle: "medium",
      timeZone: "UTC",
    });
  if (item.type === "invoice-due" && item.invoice)
    return (
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <FormDialog
          title={t("registerPayment")}
          triggerLabel={t("registerPayment")}
          triggerVariant="soft"
          triggerSize="sm"
          triggerIcon="none"
        >
          <PaymentForm
            card={item.invoice.card}
            invoice={item.invoice}
            accounts={accounts}
            today={today}
          />
        </FormDialog>
      </div>
    );
  const { occurrence } = item;
  if (!occurrence) {
    const href = agendaHref(item);
    return href ? (
      <Button asChild variant="text" size="sm">
        <Link href={href}>{planning("open")}</Link>
      </Button>
    ) : null;
  }
  return (
    <OccurrenceActions
      recurrenceId={item.refId}
      version={context.versionOf(item.refId)}
      name={item.title}
      icon={context.iconOf(item.categoryId, occurrence.kind)}
      kind={occurrence.kind}
      date={item.date}
      effectiveDate={item.effectiveDate}
      today={today}
      amount={occurrence.amount}
      amountType={occurrence.amountType}
      accountId={occurrence.accountId}
      accounts={accounts}
      status={item.status}
      entryId={occurrence.entryId}
      overridden={occurrence.overridden}
      candidates={(item.candidates ?? []).map((candidate) => ({
        id: candidate.id,
        dateLabel: longDay(candidate.date),
        amount: candidate.amount,
        description: candidate.description,
      }))}
    />
  );
}
