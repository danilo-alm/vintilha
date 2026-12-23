"use client";
import { useTranslations } from "next-intl";
import {
  ResourceForm,
  normalizeMoney,
  type Field,
} from "@/components/forms/resource-form";
import type { Recurrence, RecurrenceDetails } from "../domain/recurrence";

export function RecurrenceEditor({
  recurrence,
  prefill,
  mode,
  accounts,
  categories,
  today,
  id,
}: {
  recurrence?: Omit<Recurrence, "exceptions" | "links">;
  prefill?: Partial<RecurrenceDetails>;
  mode: "create" | "edit" | "future";
  accounts: { id: string; nickname: string }[];
  categories: { id: string; name: string }[];
  today: string;
  id: string;
}) {
  const t = useTranslations("Planning");
  const source = recurrence ? { ...recurrence, ...prefill } : prefill;
  const fields: Field[] = [
    ...(mode === "future"
      ? ([
          {
            name: "from",
            label: t("changeFrom"),
            type: "date",
            hint: t("changeFromHint"),
          },
        ] as Field[])
      : []),
    { name: "name", label: t("name"), type: "text", max: 80, wide: true },
    {
      name: "kind",
      label: t("kind"),
      type: "select",
      options: [
        { value: "expense", label: t("expense") },
        { value: "income", label: t("income") },
      ],
    },
    { name: "amount", label: t("amount"), type: "money" },
    {
      name: "amountType",
      label: t("amountType"),
      type: "select",
      options: [
        { value: "fixed", label: t("amountSame") },
        { value: "estimated", label: t("amountVaries") },
      ],
      hint: t("amountTypeHint"),
    },
    {
      name: "interval",
      label: t("interval"),
      type: "integer",
      min: 1,
      max: 365,
      hint: t("intervalHint"),
    },
    {
      name: "unit",
      label: t("unit"),
      type: "select",
      options: (["day", "week", "month", "year"] as const).map((u) => ({
        value: u,
        label: t(`unit_${u}`),
      })),
    },
    {
      name: "startDate",
      label: t("startDate"),
      type: "date",
      hint: t("startDateHint"),
    },
    { name: "endDate", label: t("endDate"), type: "date", optional: true },
    {
      name: "accountId",
      label: t("account"),
      type: "select",
      options: accounts.map((a) => ({ value: a.id, label: a.nickname })),
    },
    {
      name: "categoryId",
      label: t("category"),
      type: "select",
      options: [
        { value: "", label: t("none") },
        ...categories.map((c) => ({ value: c.id, label: c.name })),
      ],
      when: (v) => v.kind === "expense",
    },
  ];
  const endpoint = recurrence
    ? `/api/planning/recurrences/${recurrence.id}`
    : "/api/planning/recurrences";
  return (
    <ResourceForm
      id={id}
      fields={fields}
      initial={{
        from: today,
        name: source?.name ?? "",
        kind: source?.kind ?? "expense",
        amount: source?.amount ?? "",
        amountType: source?.amountType ?? "fixed",
        unit: source?.unit ?? "month",
        interval: String(source?.interval ?? 1),
        startDate: source?.startDate ?? today,
        endDate: source?.endDate ?? "",
        accountId: source?.accountId ?? accounts[0]?.id ?? "",
        categoryId: source?.categoryId ?? "",
      }}
      endpoint={endpoint}
      method={recurrence ? "PATCH" : "POST"}
      build={(v) => {
        const details = {
          name: String(v.name).trim(),
          kind: v.kind,
          amount: normalizeMoney(String(v.amount)),
          amountType: v.amountType,
          unit: v.unit,
          interval: Number(v.interval),
          startDate: v.startDate,
          endDate: v.endDate || null,
          accountId: v.accountId,
          categoryId: v.kind === "expense" ? v.categoryId || null : null,
          active: recurrence?.active ?? true,
        };
        if (mode === "create") return details;
        return mode === "edit"
          ? { action: "edit", version: recurrence!.version, details }
          : {
              action: "changeFuture",
              version: recurrence!.version,
              from: v.from,
              details,
            };
      }}
      submitLabel={t(
        mode === "create"
          ? "createRecurrence"
          : mode === "edit"
            ? "saveChanges"
            : "changeFuture",
      )}
      savingLabel={t("saving")}
      savedLabel={t("saved")}
      invalidLabel={t("invalidField")}
      reviewHref="/app/planning/agenda"
      resetOnSuccess={mode === "create" && !prefill}
    />
  );
}
