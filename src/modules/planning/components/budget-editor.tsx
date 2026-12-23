"use client";
import { useTranslations } from "next-intl";
import {
  ResourceForm,
  normalizeMoney,
  type Field,
} from "@/components/forms/resource-form";
import { ActionButton } from "@/components/forms/action-button";
import { FormDialog } from "@/components/ui/form-dialog";
import { StarterCategories } from "@/modules/transactions/components/starter-categories";
import type { Budget } from "../domain/budget";

/** Create form, contextual editing and archive/restore actions for one budget. */
export function BudgetEditor({
  budget,
  categories,
  defaultMonth,
  restoreOnly = false,
}: {
  budget?: Partial<Budget> & Pick<Budget, "id" | "version" | "name">;
  categories: { id: string; name: string }[];
  defaultMonth: string;
  restoreOnly?: boolean;
}) {
  const t = useTranslations("Planning");
  if (restoreOnly && budget)
    return (
      <ActionButton
        endpoint={`/api/planning/budgets/${budget.id}`}
        body={{ action: "archive", version: budget.version, archived: false }}
        label={t("restore")}
        reviewHref="/app/planning/budgets"
      />
    );
  const fields: Field[] = [
    { name: "name", label: t("name"), type: "text", max: 80, wide: true },
    {
      name: "categoryId",
      label: t("budgetCategory"),
      type: "select",
      options: [
        { value: "", label: t("overall") },
        ...categories.map((c) => ({ value: c.id, label: c.name })),
      ],
      hint: t("budgetCategoryHint"),
    },
    { name: "limit", label: t("limit"), type: "money" },
    { name: "startMonth", label: t("startMonth"), type: "month" },
    {
      name: "carryOver",
      label: t("carryOver"),
      type: "select",
      options: [
        { value: "reset", label: t("carryNo") },
        { value: "carry", label: t("carryYes") },
      ],
    },
    {
      name: "cardBase",
      label: t("cardBase"),
      type: "select",
      options: [
        { value: "commitments", label: t("baseCommitments") },
        { value: "consumption", label: t("baseConsumption") },
      ],
      hint: t("cardBaseHint"),
    },
    {
      name: "alertPercent",
      label: t("alertPercent"),
      type: "integer",
      min: 1,
      max: 100,
    },
  ];
  const form = (
    <ResourceForm
      id={`budget-${budget?.id ?? "new"}`}
      fields={fields}
      initial={{
        name: budget?.name ?? "",
        categoryId: budget?.categoryId ?? "",
        limit: budget?.limit ?? "",
        startMonth: budget?.startMonth ?? defaultMonth,
        carryOver: budget?.carryOver ?? "reset",
        cardBase: budget?.cardBase ?? "commitments",
        alertPercent: String(budget?.alertPercent ?? 80),
      }}
      endpoint={
        budget ? `/api/planning/budgets/${budget.id}` : "/api/planning/budgets"
      }
      method={budget ? "PATCH" : "POST"}
      build={(v) => {
        const details = {
          name: String(v.name).trim(),
          categoryId: v.categoryId || null,
          limit: normalizeMoney(String(v.limit)),
          startMonth: v.startMonth,
          carryOver: v.carryOver,
          cardBase: v.cardBase,
          alertPercent: Number(v.alertPercent),
        };
        return budget
          ? { action: "edit", version: budget.version, details }
          : details;
      }}
      submitLabel={t(budget ? "saveChanges" : "createBudget")}
      savingLabel={t("saving")}
      savedLabel={t("saved")}
      invalidLabel={t("invalidField")}
      reviewHref="/app/planning/budgets"
      resetOnSuccess={!budget}
    />
  );
  return budget ? (
    <div className="mt-3 flex flex-wrap items-center gap-1.5">
      <FormDialog
        title={`${t("edit")}: ${budget.name}`}
        triggerLabel={t("edit")}
        triggerVariant="outline"
        triggerIcon="pencil"
        description={t("budgetNote")}
        size="lg"
      >
        {form}
      </FormDialog>
      <ActionButton
        endpoint={`/api/planning/budgets/${budget.id}`}
        body={{ action: "archive", version: budget.version, archived: true }}
        label={t("archive")}
        reviewHref="/app/planning/budgets"
      />
    </div>
  ) : (
    <div className="space-y-4">
      {categories.length === 0 && <StarterCategories />}
      {form}
    </div>
  );
}
