import { useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { usePlanningPage } from "@/lib/entity-selectors";
import { useWrite } from "~/data/use-write";
import { FieldGroup, Segmented } from "~/forms/fields";
import { ActionRow, SheetWaiting } from "~/planning/parts";
import { RecurrenceForm } from "~/planning/recurrence-form";
import { Notice } from "~/ui/layout";

/** Everything that changes one series: its data, its terms from a date on, or a pause. */
export default function EditRecurrence() {
  const t = useTranslations("Planning");
  const flow = useTranslations("LedgerFlow");
  const router = useRouter();
  const params = useLocalSearchParams<{
    id: string;
    mode?: string;
    /** What was last charged, when it changed. */
    amount?: string;
  }>();
  const { data, error } = usePlanningPage("agenda", "");
  const pause = useWrite();
  const [mode, setMode] = useState<"edit" | "future">(
    params.mode === "future" ? "future" : "edit",
  );
  const recurrence = data?.recurrences.find(
    (one) => one.recurrence.id === params.id,
  )?.recurrence;
  if (!data || !recurrence)
    return <SheetWaiting title={t("edit")} loading={!data} failed={!!error} />;
  const { active } = recurrence;
  return (
    <RecurrenceForm
      key={mode}
      mode={mode}
      data={data}
      recurrence={recurrence}
      prefill={params.amount ? { amount: params.amount } : undefined}
      head={
        <Segmented
          label={t("recurrences")}
          options={[
            { value: "edit", label: t("edit") },
            { value: "future", label: t("changeUpcoming") },
          ]}
          value={mode}
          onChange={setMode}
        />
      }
      foot={
        mode === "edit" && (
          <>
            {pause.error && <Notice tone="danger">{flow(pause.error)}</Notice>}
            <FieldGroup>
              <ActionRow
                last
                icon={
                  active
                    ? { ios: "pause.circle", android: "pause_circle" }
                    : { ios: "play.circle", android: "play_circle" }
                }
                title={t(active ? "pause" : "reactivate")}
                pending={pause.pending}
                onPress={async () => {
                  const done = await pause.send(
                    `/api/planning/recurrences/${recurrence.id}`,
                    "PATCH",
                    {
                      action: "setActive",
                      version: recurrence.version,
                      active: !active,
                    },
                  );
                  if (done) router.back();
                }}
              />
            </FieldGroup>
          </>
        )
      }
    />
  );
}
