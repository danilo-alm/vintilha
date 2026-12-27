import { useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { useTranslations } from "use-intl";
import { todayInBrazil } from "@/lib/brazil-date";
import { usePlanningPage } from "@/lib/entity-selectors";
import { goalKinds } from "@/modules/planning/domain/goal";
import {
  goalAnswers,
  usualDeadlines,
} from "@/modules/planning/read-models/goal-answers";
import { useWrite } from "~/data/use-write";
import { useAnswers } from "~/forms/record";
import { Sheet } from "~/forms/sheet";
import { GoalFields, useGoalForm } from "~/planning/goal-fields";
import { SheetWaiting, useCloseSheet } from "~/planning/parts";

export default function NewGoalOf() {
  const x = useTranslations("GoalFlow");
  const params = useLocalSearchParams<{ kind: string }>();
  const kind = goalKinds.find((one) => one === params.kind) ?? "goal";
  const { data, error: failure } = usePlanningPage("goals", "");
  const close = useCloseSheet();
  const { detailsOf, problemsOf } = useGoalForm();
  const { pending, error, create } = useWrite();
  const [requestId] = useState(() => crypto.randomUUID());
  const form = useAnswers(
    () => ({
      ...goalAnswers(),
      kind: kind as string,
      // A yearly bill needs its due date.
      deadline:
        kind === "provision" ? usualDeadlines(todayInBrazil())[1]!.date : "",
    }),
    problemsOf,
  );
  if (!data)
    return (
      <SheetWaiting title={x(`kind_${kind}`)} loading failed={!!failure} />
    );
  return (
    <Sheet
      title={x(`kind_${kind}`)}
      saving={pending}
      error={error}
      onSave={async () => {
        if (!form.ready()) return;
        if (
          await create("/api/planning/goals", detailsOf(form.values), requestId)
        )
          close();
      }}
    >
      <GoalFields form={form} data={data} />
    </Sheet>
  );
}
