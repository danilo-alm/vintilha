"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FormDialogCancel, useFormDialog } from "@/components/ui/form-dialog";
import { Select } from "@/components/ui/select";
import { useHydrated } from "@/lib/use-hydrated";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/ui/field";
import { DateField } from "@/components/ui/date-field";

/** Keeps this exact recorte as a new, numbered version and opens it. */
export function SaveVersion({
  input,
}: {
  input: { type: string; from: string; to: string; accountIds?: string[] };
}) {
  const t = useTranslations("ReportsUI");
  const router = useRouter();
  const ready = useHydrated();
  const { pending, error, send } = useMutation();
  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        variant="outline"
        aria-busy={pending}
        disabled={!ready || pending}
        onClick={async () => {
          const saved = await send("/api/reports/versions", "POST", input);
          if (saved) router.push(`/app/reports/${saved.version.id}`);
        }}
      >
        <Save aria-hidden="true" />
        {t("saveVersion")}
      </Button>
      <MutationError error={error} reviewHref="/app/reports" />
    </div>
  );
}

export function ClosingForm({
  months,
}: {
  months: { value: string; label: string }[];
}) {
  const t = useTranslations("ReportsUI");
  const router = useRouter();
  const dialog = useFormDialog();
  const { pending, error, send } = useMutation();
  const [done, setDone] = useState(false);
  return (
    <form
      className="space-y-3"
      onSubmit={async (event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const saved = await send("/api/reports/closings", "POST", {
          month: data.get("month"),
          note: data.get("note") ?? "",
        });
        if (saved) {
          setDone(true);
          dialog?.complete(t("closed"));
          router.refresh();
        }
      }}
    >
      <Field id="closing-month" label={t("closingMonth")}>
        <Select
          name="month"

          defaultValue={months[0]?.value}
          options={months}
        />
      </Field>
      <Field id="closing-note" label={t("closingNote")}>
        <Textarea name="note" maxLength={500} rows={3} />
      </Field>
      <MutationError error={error} reviewHref="/app/reports?tab=closing" />
      <div className="action-row flex flex-wrap justify-end gap-2">
        <FormDialogCancel />
        <Button type="submit" aria-busy={pending} disabled={pending || done}>
          {t("closeMonth")}
        </Button>
      </div>
    </form>
  );
}

export function ReopenClosing({ id, month }: { id: string; month: string }) {
  const t = useTranslations("ReportsUI");
  const router = useRouter();
  const { error, send } = useMutation();
  return (
    <ConfirmDialog
      title={t("reopenTitle", { month })}
      description={t("reopenNote")}
      confirmLabel={t("reopen")}
      triggerLabel={t("reopen")}
      triggerVariant="ghost"
      triggerSize="sm"
      error={
        <MutationError error={error} reviewHref="/app/reports?tab=closing" />
      }
      onConfirm={async () =>
        (await send(`/api/reports/closings/${id}`, "DELETE", {})) ?? false
      }
      onComplete={() => router.refresh()}
    />
  );
}

export function ScheduleForm({
  types,
  defaultDate,
  minDate,
}: {
  types: { value: string; label: string }[];
  defaultDate: string;
  minDate: string;
}) {
  const t = useTranslations("ReportsUI");
  const router = useRouter();
  const dialog = useFormDialog();
  const { pending, error, send } = useMutation();
  return (
    <form
      className="space-y-3"
      onSubmit={async (event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const saved = await send("/api/reports/schedules", "POST", {
          type: data.get("type"),
          frequency: data.get("frequency"),
          nextRun: data.get("nextRun"),
        });
        if (saved) {
          dialog?.complete(t("scheduleSaved"));
          router.refresh();
        }
      }}
    >
      <Field id="schedule-type" label={t("reportType")}>
        <Select
          name="type"

          defaultValue={types[0]?.value}
          options={types}
        />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="schedule-frequency" label={t("frequency")}>
          <Select
            name="frequency"

            defaultValue="monthly"
            options={[
              { value: "monthly", label: t("frequency_monthly") },
              { value: "weekly", label: t("frequency_weekly") },
            ]}
          />
        </Field>
        <Field id="schedule-next" label={t("nextRun")}>
          <DateField
            name="nextRun"
            required
            min={minDate}
            defaultValue={defaultDate}
          />
        </Field>
      </div>
      <MutationError error={error} reviewHref="/app/reports?tab=schedules" />
      <div className="action-row flex flex-wrap justify-end gap-2">
        <FormDialogCancel />
        <Button type="submit" aria-busy={pending} disabled={pending}>
          {t("schedule")}
        </Button>
      </div>
    </form>
  );
}

export function ScheduleToggle({
  id,
  active,
  name,
}: {
  id: string;
  active: boolean;
  name: string;
}) {
  const t = useTranslations("ReportsUI");
  const router = useRouter();
  const ready = useHydrated();
  const { pending, error, send } = useMutation();
  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        variant="ghost"
        size="sm"
        aria-busy={pending}
        disabled={!ready || pending}
        aria-label={`${t(active ? "pause" : "resume")}: ${name}`}
        onClick={async () => {
          const saved = await send(`/api/reports/schedules/${id}`, "PATCH", {
            active: !active,
          });
          if (saved) router.refresh();
        }}
      >
        {t(active ? "pause" : "resume")}
      </Button>
      <MutationError error={error} reviewHref="/app/reports?tab=schedules" />
    </div>
  );
}
