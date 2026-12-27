import { useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { useTranslations } from "use-intl";
import { usePlanningPage } from "@/lib/entity-selectors";
import { LimitForm } from "~/planning/limit-form";
import { SheetWaiting } from "~/planning/parts";

/** `?month=` is the one where the limit was found: before its first month it is not listed. */
export default function EditLimit() {
  const t = useTranslations("Planning");
  const { id, month } = useLocalSearchParams<{ id: string; month?: string }>();
  const { data, error } = usePlanningPage(
    "budgets",
    month ? `month=${month}` : "",
  );
  const live = data?.items.find(({ budget }) => budget.id === id)?.budget;
  // Archiving takes it off the list while the sheet is still closing.
  const [kept, setKept] = useState(live);
  if (live && live !== kept) setKept(live);
  const budget = live ?? kept;
  if (!data || !budget)
    return <SheetWaiting title={t("edit")} loading={!data} failed={!!error} />;
  return <LimitForm view={data} budget={budget} />;
}
