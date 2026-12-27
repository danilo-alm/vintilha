import { useLocalSearchParams } from "expo-router";
import { useTranslations } from "use-intl";
import { usePlanningPage } from "@/lib/entity-selectors";
import {
  seriesAccounts,
  suggestedRecurrence,
} from "@/modules/planning/read-models/recurrence-answers";
import { Sheet } from "~/forms/sheet";
import { SheetWaiting } from "~/planning/parts";
import { RecurrenceForm } from "~/planning/recurrence-form";
import { Text } from "~/ui/text";

/** `suggestion` is the key of a series that the history suggests. */
export default function NewRecurrence() {
  const t = useTranslations("Planning");
  const { suggestion } = useLocalSearchParams<{ suggestion?: string }>();
  const { data, error } = usePlanningPage("agenda", "");
  if (!data)
    return <SheetWaiting title={t("newRecurrence")} loading failed={!!error} />;
  const accounts = seriesAccounts(data.accounts);
  if (!accounts.length)
    return (
      <Sheet title={t("newRecurrence")}>
        <Text tone="muted-foreground">{t("needAccount")}</Text>
      </Sheet>
    );
  const found = data.suggestions.find(({ key }) => key === suggestion);
  return (
    <RecurrenceForm
      mode="create"
      data={data}
      prefill={found && suggestedRecurrence(found, accounts)}
    />
  );
}
