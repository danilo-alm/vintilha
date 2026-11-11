"use client";
import { useTranslations } from "next-intl";
import {
  ResourceForm,
  normalizeMoney,
  type Field,
} from "@/components/forms/resource-form";
import { ActionButton } from "@/components/forms/action-button";
import { FormDialog } from "@/components/ui/form-dialog";
import type { Goal } from "../domain/goal";

export function GoalEditor({
  goal,
  accounts,
  categories,
  today,
}: {
  goal?: Omit<Goal, "contributions">;
  accounts: { id: string; nickname: string }[];
  categories: { id: string; name: string }[];
  today: string;
}) {
  const t = useTranslations("Planning");
  const fields: Field[] = [
    {
      name: "kind",
      label: t("goalKind"),
      type: "select",
      options: [
        { value: "goal", label: t("kind_goal") },
        { value: "provision", label: t("kind_provision") },
        { value: "emergency", label: t("kind_emergency") },
      ],
      hint: t("goalKindHint"),
    },
    { name: "name", label: t("name"), type: "text", max: 80 },
    {
      name: "target",
      label: t("target"),
      type: "money",
      when: (v) => v.kind !== "emergency",
    },
    {
      name: "deadline",
      label: t("deadline"),
      type: "date",
      optional: true,
      hint: t("deadlineHint"),
    },
    {
      name: "priority",
      label: t("priority"),
      type: "select",
      options: [
        { value: "1", label: t("priority_1") },
        { value: "2", label: t("priority_2") },
        { value: "3", label: t("priority_3") },
      ],
    },
    {
      name: "accountId",
      label: t("reserveAccount"),
      type: "select",
      options: [
        { value: "", label: t("none") },
        ...accounts.map((a) => ({ value: a.id, label: a.nickname })),
      ],
      hint: t("reserveAccountHint"),
    },
    {
      name: "categoryId",
      label: t("provisionCategory"),
      type: "select",
      options: [
        { value: "", label: t("none") },
        ...categories.map((c) => ({ value: c.id, label: c.name })),
      ],
      when: (v) => v.kind === "provision",
    },
    {
      name: "emergencyMonths",
      label: t("emergencyMonths"),
      type: "integer",
      min: 1,
      max: 60,
      when: (v) => v.kind === "emergency",
    },
    {
      name: "essentialCategoryIds",
      label: t("essentialCategories"),
      type: "multi",
      options: categories.map((c) => ({ value: c.id, label: c.name })),
      hint: t("essentialHint"),
      optional: true,
      when: (v) => v.kind === "emergency",
      wide: true,
    },
    {
      name: "essentialMonthly",
      label: t("essentialMonthly"),
      type: "money",
      optional: true,
      when: (v) => v.kind === "emergency",
      hint: t("essentialMonthlyHint"),
    },
  ];
  const form = (
    <ResourceForm
      id={`goal-${goal?.id ?? "new"}`}
      fields={fields}
      initial={{
        kind: goal?.kind ?? "goal",
        name: goal?.name ?? "",
        target: goal?.target ?? "",
        deadline: goal?.deadline ?? "",
        priority: String(goal?.priority ?? 2),
        accountId: goal?.accountId ?? "",
        categoryId: goal?.categoryId ?? "",
        emergencyMonths: String(goal?.emergencyMonths ?? 6),
        essentialCategoryIds: (goal?.essentialCategoryIds ?? []).join("|"),
        essentialMonthly: goal?.essentialMonthly ?? "",
      }}
      endpoint={goal ? `/api/planning/goals/${goal.id}` : "/api/planning/goals"}
      method={goal ? "PATCH" : "POST"}
      build={(v) => {
        const emergency = v.kind === "emergency";
        const details = {
          kind: v.kind,
          name: String(v.name).trim(),
          target: emergency ? null : normalizeMoney(String(v.target)),
          deadline: v.deadline || null,
          priority: Number(v.priority),
          accountId: v.accountId || null,
          categoryId: v.kind === "provision" ? v.categoryId || null : null,
          emergencyMonths: emergency ? Number(v.emergencyMonths) : null,
          essentialCategoryIds: emergency
            ? String(v.essentialCategoryIds).split("|").filter(Boolean)
            : [],
          essentialMonthly:
            emergency && v.essentialMonthly
              ? normalizeMoney(String(v.essentialMonthly))
              : null,
        };
        return goal
          ? { action: "edit", version: goal.version, details }
          : details;
      }}
      submitLabel={t(goal ? "saveChanges" : "createGoal")}
      savingLabel={t("saving")}
      savedLabel={t("saved")}
      invalidLabel={t("invalidField")}
      reviewHref="/app/planning/goals"
      resetOnSuccess={!goal}
    />
  );
  if (!goal) return form;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-divider pt-3">
      {goal.status === "active" && (
        <FormDialog
          title={`${t("contribute")}: ${goal.name}`}
          triggerLabel={t("contribute")}
          triggerVariant="soft"
          triggerIcon="plus"
          description={t("reserveStaysInBalance")}
        >
          <ResourceForm
            id={`contribute-${goal.id}`}
            fields={[
              { name: "date", label: t("date"), type: "date" },
              {
                name: "amount",
                label: t("contributionAmount"),
                type: "signed-money",
                hint: t("contributionHint"),
              },
              {
                name: "note",
                label: t("note"),
                type: "text",
                max: 200,
                optional: true,
                wide: true,
              },
            ]}
            initial={{ date: today, amount: "", note: "" }}
            endpoint={`/api/planning/goals/${goal.id}`}
            method="PATCH"
            build={(v, requestId) => ({
              action: "contribute",
              version: goal.version,
              requestId,
              date: v.date,
              amount: normalizeMoney(String(v.amount)),
              note: String(v.note).trim(),
            })}
            submitLabel={t("registerContribution")}
            savingLabel={t("saving")}
            savedLabel={t("saved")}
            invalidLabel={t("invalidField")}
            reviewHref="/app/planning/goals"
            resetOnSuccess
            idempotent
          />
        </FormDialog>
      )}
      <FormDialog
        title={`${t("edit")}: ${goal.name}`}
        triggerLabel={t("edit")}
        triggerVariant="outline"
        triggerIcon="pencil"
        size="lg"
      >
        {form}
      </FormDialog>
      <div className="contents">
        {goal.status === "active" ? (
          <>
            <ActionButton
              endpoint={`/api/planning/goals/${goal.id}`}
              body={{
                action: "setStatus",
                version: goal.version,
                status: "completed",
              }}
              label={t("complete")}
              variant="outline"
              reviewHref="/app/planning/goals"
            />
            <ActionButton
              endpoint={`/api/planning/goals/${goal.id}`}
              body={{
                action: "setStatus",
                version: goal.version,
                status: "archived",
              }}
              label={t("archive")}
              reviewHref="/app/planning/goals"
            />
          </>
        ) : (
          <ActionButton
            endpoint={`/api/planning/goals/${goal.id}`}
            body={{
              action: "setStatus",
              version: goal.version,
              status: "active",
            }}
            label={t("reopen")}
            reviewHref="/app/planning/goals"
          />
        )}
      </div>
    </div>
  );
}
