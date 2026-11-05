"use client";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { FormDialog, FormDialogCancel } from "@/components/ui/form-dialog";
import { ActionButton } from "@/components/forms/action-button";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";
import type { Scenario } from "../application/planning";
import {
  ScenarioBuilder,
  ScenarioResult,
  type ScenarioRun,
} from "./scenario-builder";

export function SavedScenario({
  scenario,
  categories,
  month,
  summary,
}: {
  scenario: Scenario;
  categories: { id: string; name: string }[];
  month: string;
  summary: string;
}) {
  const t = useTranslations("Planning");
  return (
    <li className="px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[13px] font-medium break-words">{scenario.name}</p>
          <p className="text-xs leading-4 text-muted-foreground">{summary}</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <FormDialog
            title={`${t("scenarioResult")}: ${scenario.name}`}
            triggerLabel={t("run")}
            triggerVariant="soft"
            triggerIcon="none"
            size="lg"
          >
            <RunSavedScenario id={scenario.id} />
          </FormDialog>
          <FormDialog
            title={`${t("edit")}: ${scenario.name}`}
            triggerLabel={t("edit")}
            triggerVariant="outline"
            triggerIcon="pencil"
            description={t("scenariosNote")}
            size="lg"
          >
            <ScenarioBuilder
              scenario={scenario}
              categories={categories}
              month={month}
            />
          </FormDialog>
          <ActionButton
            endpoint={`/api/planning/scenarios/${scenario.id}`}
            body={{
              action: "archive",
              version: scenario.version,
              archived: true,
            }}
            label={t("archive")}
            reviewHref="/app/planning/projection"
          />
        </div>
      </div>
    </li>
  );
}

/** The dialog mounts this component on demand; simulation never closes it or writes a movement. */
function RunSavedScenario({ id }: { id: string }) {
  const t = useTranslations("Planning");
  const { pending, error, send } = useMutation();
  const [result, setResult] = useState<ScenarioRun | null>(null);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void send("/api/planning/scenarios/run", "POST", { id }).then(
      (response) => {
        if (response) setResult(response as ScenarioRun);
      },
    );
  }, [id, send]);
  return (
    <div className="min-w-0" aria-busy={pending}>
      {pending && (
        <p role="status" className="text-[13px] text-muted-foreground">
          {t("simulating")}
        </p>
      )}
      <MutationError error={error} reviewHref="/app/planning/projection" />
      {result && <ScenarioResult result={result} />}
      <div className="mt-3 flex flex-wrap gap-2">
        <FormDialogCancel />
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={async () => {
            const response = await send("/api/planning/scenarios/run", "POST", {
              id,
            });
            if (response) setResult(response as ScenarioRun);
          }}
        >
          {t("run")}
        </Button>
      </div>
    </div>
  );
}
