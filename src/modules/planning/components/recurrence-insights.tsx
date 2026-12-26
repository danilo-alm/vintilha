"use client";

import { useTranslations } from "next-intl";
import { ActionButton } from "@/components/forms/action-button";
import { FormDialog } from "@/components/ui/form-dialog";
import { Panel } from "@/components/ui/panel";
import type { PayAccount } from "@/modules/cards/components/pay-accounts";
import type { LabelIconKey } from "@/modules/transactions/domain/label-icon";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import type { Recurrence, RecurrenceSignal } from "../domain/recurrence";
import { RecurrenceEditor } from "./recurrence-editor";

/**
 * Hypotheses raised from realized occurrences. Bank data cannot tell whether a service is used, so
 * every sentence reports what changed and leaves the decision to the reader.
 */
export function RecurrenceInsights({
  signals,
  similar,
  recurrences,
  accounts,
  categories,
  today,
}: {
  signals: RecurrenceSignal[];
  similar: {
    key: string;
    recurrenceIds: [string, string];
    reason: "name" | "amount";
  }[];
  recurrences: Omit<Recurrence, "exceptions" | "links">[];
  accounts: readonly PayAccount[];
  categories: readonly { id: string; name: string; icon: LabelIconKey }[];
  today: string;
}) {
  const x = useTranslations("PlanningExtras");
  const t = useTranslations("Planning");
  const known = (id: string) => recurrences.find((r) => r.id === id);
  const shownSignals = signals.filter((s) => known(s.recurrenceId));
  const shownSimilar = similar.filter(
    (pair) => known(pair.recurrenceIds[0]) && known(pair.recurrenceIds[1]),
  );
  if (!shownSignals.length && !shownSimilar.length) return null;
  const dismiss = (key: string, signature: string) => (
    <ActionButton
      endpoint="/api/planning/suggestions"
      method="POST"
      // Only the key filters a dismissed insight; the signature never carries a value.
      body={{ key, signature }}
      label={x("insightDismiss")}
      variant="text"
      reviewHref="/app/planning/agenda"
    />
  );
  return (
    <Panel flush title={x("insightsTitle")} description={x("insightsNote")}>
      <ul className="rows">
        {shownSignals.map((signal) => {
          const recurrence = known(signal.recurrenceId)!;
          return (
            <li key={signal.key} className="px-4 py-3 sm:px-5.5">
              <p className="text-[15px] leading-5 font-medium [overflow-wrap:anywhere]">
                {x(`insight_${signal.type}`, { name: recurrence.name })}
              </p>
              {signal.type === "price" ? (
                <dl className="mt-0.5 flex flex-wrap gap-x-3 text-[13px] leading-[1.125rem] text-muted-foreground">
                  <div className="flex gap-1">
                    <dt>{x("insightExpected")}</dt>
                    <dd>
                      <MoneyValue value={signal.expected} />
                    </dd>
                  </div>
                  <div className="flex gap-1">
                    <dt>{x("insightObserved")}</dt>
                    <dd className="font-medium text-foreground">
                      <MoneyValue value={signal.observed} />
                    </dd>
                  </div>
                </dl>
              ) : (
                <p className="mt-0.5 text-[13px] leading-[1.125rem] text-muted-foreground">
                  {x("insightFrequencyDetail", {
                    observed: signal.observed,
                    expected: signal.expected,
                  })}
                </p>
              )}
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <FormDialog
                  title={`${t("changeFuture")}: ${recurrence.name}`}
                  triggerLabel={x("insightReview")}
                  triggerVariant="soft"
                  triggerSize="sm"
                  triggerIcon="none"
                  size="lg"
                >
                  <RecurrenceEditor
                    id={`insight-${signal.key}`}
                    mode="future"
                    recurrence={recurrence}
                    prefill={
                      signal.type === "price"
                        ? { amount: signal.observed }
                        : undefined
                    }
                    accounts={accounts}
                    categories={categories}
                    today={today}
                  />
                </FormDialog>
                {dismiss(signal.key, signal.type)}
              </div>
            </li>
          );
        })}
        {shownSimilar.map((pair) => {
          const [a, b] = pair.recurrenceIds.map((id) => known(id)!) as [
            Recurrence,
            Recurrence,
          ];
          return (
            <li key={pair.key} className="px-4 py-3 sm:px-5.5">
              <p className="text-[15px] leading-5 font-medium [overflow-wrap:anywhere]">
                {x("insightSimilar", { a: a.name, b: b.name })}
              </p>
              <p className="mt-0.5 text-[13px] leading-[1.125rem] text-muted-foreground">
                {x(`insightSimilar_${pair.reason}`)}
              </p>
              <div className="mt-1">{dismiss(pair.key, pair.reason)}</div>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
