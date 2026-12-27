import { useLocalSearchParams } from "expo-router";
import { useTranslations } from "use-intl";
import { usePlanningPage } from "@/lib/entity-selectors";
import { LimitForm } from "~/planning/limit-form";
import { SheetWaiting } from "~/planning/parts";

/** `?category=` is the one that the limit starts from. */
export default function NewLimit() {
  const t = useTranslations("Planning");
  const { category } = useLocalSearchParams<{ category?: string }>();
  const { data, error } = usePlanningPage("budgets", "");
  if (!data)
    return <SheetWaiting title={t("newBudget")} loading failed={!!error} />;
  return <LimitForm view={data} suggested={category} />;
}
