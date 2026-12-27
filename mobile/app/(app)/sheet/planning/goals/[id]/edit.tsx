import { useState } from "react";
import { useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { goalAnswers } from "@/modules/planning/read-models/goal-answers";
import { useWrite } from "~/data/use-write";
import { FieldGroup } from "~/forms/fields";
import { useAnswers } from "~/forms/record";
import { Sheet } from "~/forms/sheet";
import {
  GoalFields,
  useGoalForm,
  type GoalsData,
} from "~/planning/goal-fields";
import { ActionRow, SheetWaiting } from "~/planning/parts";
import { useGoal } from "~/planning/use-goal";

export default function EditGoal() {
  const t = useTranslations("Planning");
  const { data, item, failed } = useGoal();
  if (!data || !item)
    return <SheetWaiting title={t("edit")} loading={!data} failed={failed} />;
  return <GoalEdit data={data} goal={item.goal} />;
}

function GoalEdit({
  data,
  goal,
}: {
  data: GoalsData;
  goal: GoalsData["view"]["items"][number]["goal"];
}) {
  const t = useTranslations("Planning");
  const router = useRouter();
  const { detailsOf, problemsOf } = useGoalForm();
  const saving = useWrite();
  const moving = useWrite();
  const [moved, setMoved] = useState<string | null>(null);
  const form = useAnswers(() => goalAnswers(goal), problemsOf);
  const url = `/api/planning/goals/${goal.id}`;
  const status = async (next: "completed" | "archived" | "active") => {
    setMoved(next);
    if (
      await moving.send(url, "PATCH", {
        action: "setStatus",
        version: goal.version,
        status: next,
      })
    )
      router.back();
  };
  const pendingOf = (next: string) => moving.pending && moved === next;
  return (
    <Sheet
      title={goal.name}
      saving={saving.pending || moving.pending}
      error={saving.error ?? moving.error}
      onSave={async () => {
        if (!form.ready()) return;
        if (
          await saving.send(url, "PATCH", {
            action: "edit",
            version: goal.version,
            details: detailsOf(form.values),
          })
        )
          router.back();
      }}
    >
      <GoalFields editing form={form} data={data} />
      <FieldGroup>
        {goal.status === "active" ? (
          <>
            <ActionRow
              title={t("complete")}
              icon={{ ios: "checkmark.circle", android: "check_circle" }}
              pending={pendingOf("completed")}
              onPress={() => void status("completed")}
            />
            <ActionRow
              last
              title={t("archive")}
              icon={{ ios: "archivebox", android: "archive" }}
              pending={pendingOf("archived")}
              onPress={() => void status("archived")}
            />
          </>
        ) : (
          <ActionRow
            last
            title={t("reopen")}
            icon={{ ios: "arrow.uturn.backward", android: "undo" }}
            pending={pendingOf("active")}
            onPress={() => void status("active")}
          />
        )}
      </FieldGroup>
    </Sheet>
  );
}
