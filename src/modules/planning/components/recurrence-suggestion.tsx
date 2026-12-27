"use client";

import { useTranslations } from "next-intl";
import { usePlanningPage } from "@/lib/entity-selectors";
import { ActionButton } from "@/components/forms/action-button";
import { FormDialog } from "@/components/ui/form-dialog";
import {
  holdsSeries,
  seriesAccounts,
  suggestedRecurrence,
} from "../read-models/recurrence-answers";
import { RecurrenceEditor } from "./recurrence-editor";

/** The form of a new series with what the history already answers. */
function SuggestedSeries({ suggestion }: { suggestion: string }) {
  // The same synced entities that raised the suggestion, read only when the form opens.
  const { data } = usePlanningPage("agenda", "");
  const found = data?.suggestions.find(({ key }) => key === suggestion);
  if (!data || !found) return null;
  const accounts = seriesAccounts(data.accounts);
  return (
    <RecurrenceEditor
      id={`suggestion-${found.key.length}-${found.dayOfMonth}-${found.amount}`}
      mode="create"
      prefill={suggestedRecurrence(found, accounts)}
      accounts={accounts}
      categories={data.categories}
      today={data.today}
    />
  );
}

/** What can be answered about movements that seem to repeat: a new series, or nothing of the kind. */
export function RecurrenceSuggestionActions({
  suggestion,
  signature,
  account,
  reviewHref,
}: {
  /** Key of the suggestion in the planning. */
  suggestion: string;
  signature: string;
  /** Where the movements happened; without it, nothing can be created. */
  account: { currency: string } | undefined;
  reviewHref: string;
}) {
  const t = useTranslations("Planning");
  const p = useTranslations("Plans");
  const x = useTranslations("PlanningExtras");
  return (
    <div className="action-row flex flex-wrap items-center justify-end gap-2">
      <ActionButton
        endpoint="/api/planning/suggestions"
        method="POST"
        body={{ key: suggestion, signature }}
        label={x("insightDismiss")}
        variant="outline"
        reviewHref={reviewHref}
      />
      {account && holdsSeries(account) && (
        <FormDialog
          title={t("newRecurrence")}
          triggerLabel={p("suggestionCreate")}
          triggerSize="sm"
          triggerIcon="none"
        >
          <SuggestedSeries suggestion={suggestion} />
        </FormDialog>
      )}
    </div>
  );
}
