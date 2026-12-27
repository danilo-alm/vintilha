import { useLocalSearchParams } from "expo-router";
import { useTranslations } from "use-intl";
import { usePlanningPage } from "@/lib/entity-selectors";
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
  if (!data.accounts.some(({ archived }) => !archived))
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
      prefill={
        found && {
          name: found.name,
          kind: found.kind,
          amount: found.amount,
          amountType: "estimated",
          unit: "month",
          interval: 1,
          startDate: found.lastDate,
          accountId: found.accountId,
          endDate: null,
          categoryId: null,
        }
      }
    />
  );
}
