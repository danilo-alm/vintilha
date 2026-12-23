"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Archive, MoreHorizontal, PencilLine } from "lucide-react";
import { TransactionsIcon } from "@/components/icons";
import { ActionButton } from "@/components/forms/action-button";
import { ResourceForm, normalizeMoney } from "@/components/forms/resource-form";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dropdown, MenuItem } from "@/components/ui/dropdown";
import { FormDialog } from "@/components/ui/form-dialog";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";
import { MenuDialog } from "./menu-dialog";

const review = "/app/planning/budgets/envelopes";
type Option = { id: string; name: string };

function DetailsForm({
  id,
  categories,
  initial,
  endpoint,
  method,
  build,
  submitLabel,
  resetOnSuccess,
}: {
  id: string;
  categories: Option[];
  initial: { name: string; categoryIds: string };
  endpoint: string;
  method: "POST" | "PATCH";
  build: (details: { name: string; categoryIds: string[] }) => unknown;
  submitLabel: string;
  resetOnSuccess?: boolean;
}) {
  const t = useTranslations("Planning");
  const x = useTranslations("PlanningExtras");
  return (
    <ResourceForm
      id={id}
      fields={[
        { name: "name", label: t("name"), type: "text", max: 80, wide: true },
        {
          name: "categoryIds",
          label: x("envelopeCategories"),
          type: "multi",
          optional: true,
          wide: true,
          hint: x("envelopeCategoriesHint"),
          options: categories.map((c) => ({ value: c.id, label: c.name })),
        },
      ]}
      initial={initial}
      endpoint={endpoint}
      method={method}
      build={(v) =>
        build({
          name: String(v.name).trim(),
          categoryIds: String(v.categoryIds).split("|").filter(Boolean),
        })
      }
      submitLabel={submitLabel}
      savingLabel={t("saving")}
      savedLabel={t("saved")}
      invalidLabel={t("invalidField")}
      reviewHref={review}
      resetOnSuccess={resetOnSuccess}
    />
  );
}

export function NewEnvelope({ categories }: { categories: Option[] }) {
  const x = useTranslations("PlanningExtras");
  return (
    <FormDialog
      title={x("envelopeNew")}
      triggerLabel={x("envelopeNew")}
      description={x("envelopeNote")}
    >
      <DetailsForm
        id="envelope-new"
        categories={categories}
        initial={{ name: "", categoryIds: "" }}
        endpoint="/api/planning/envelopes"
        method="POST"
        build={(details) => details}
        submitLabel={x("envelopeCreate")}
        resetOnSuccess
      />
    </FormDialog>
  );
}

/** Distributing is the next step of an envelope; everything else waits in the menu. */
export function EnvelopeActions({
  envelope,
  month,
  monthLabel,
  assigned,
  others,
  categories,
}: {
  envelope: {
    id: string;
    version: number;
    name: string;
    categoryIds: string[];
  };
  month: string;
  monthLabel: string;
  assigned: string;
  others: Option[];
  categories: Option[];
}) {
  const t = useTranslations("Planning");
  const x = useTranslations("PlanningExtras");
  const router = useRouter();
  const { error, send } = useMutation();
  const root = useRef<HTMLDivElement>(null);
  const fallback = useRef<HTMLElement | null>(null);
  const [dialog, setDialog] = useState<"move" | "edit" | "archive" | null>(
    null,
  );
  const endpoint = `/api/planning/envelopes/${envelope.id}`;
  const open = (next: "move" | "edit" | "archive", close: () => void) => {
    fallback.current = root.current?.querySelector(
      "button[aria-haspopup=menu]",
    ) as HTMLElement | null;
    close();
    setDialog(next);
  };
  return (
    <div ref={root} className="flex shrink-0 items-center gap-1">
      <FormDialog
        title={x("envelopeAllocateTitle", { name: envelope.name })}
        description={x("envelopeAllocateNote", { month: monthLabel })}
        triggerLabel={x("envelopeAllocate")}
        triggerVariant="soft"
        triggerSize="sm"
        triggerIcon="none"
      >
        <ResourceForm
          id={`allocate-${envelope.id}`}
          fields={[
            {
              name: "amount",
              label: x("envelopeAssignedIn", { month: monthLabel }),
              type: "money",
              wide: true,
            },
          ]}
          initial={{ amount: assigned }}
          endpoint={endpoint}
          method="PATCH"
          build={(v) => ({
            action: "allocate",
            version: envelope.version,
            month,
            amount: normalizeMoney(String(v.amount)),
          })}
          submitLabel={x("envelopeAllocate")}
          savingLabel={t("saving")}
          savedLabel={t("saved")}
          invalidLabel={t("invalidField")}
          reviewHref={review}
        />
      </FormDialog>
      <Dropdown
        label={x("moreActions", { name: envelope.name })}
        trigger={<MoreHorizontal aria-hidden="true" className="size-4" />}
      >
        {(close) => (
          <>
            {others.length > 0 && (
              <MenuItem
                icon={<TransactionsIcon className="size-4" />}
                onSelect={() => open("move", close)}
              >
                {x("envelopeMove")}
              </MenuItem>
            )}
            <MenuItem
              icon={<PencilLine className="size-4" />}
              onSelect={() => open("edit", close)}
            >
              {t("edit")}
            </MenuItem>
            <MenuItem
              icon={<Archive className="size-4" />}
              onSelect={() => open("archive", close)}
            >
              {t("archive")}
            </MenuItem>
          </>
        )}
      </Dropdown>
      {dialog === "move" && (
        <MenuDialog
          title={x("envelopeMoveTitle", { name: envelope.name })}
          description={x("envelopeMoveNote", { month: monthLabel })}
          fallbackFocus={fallback}
          onClose={() => setDialog(null)}
        >
          <ResourceForm
            id={`move-${envelope.id}`}
            fields={[
              {
                name: "toId",
                label: x("envelopeMoveTo"),
                type: "select",
                options: others.map((o) => ({ value: o.id, label: o.name })),
              },
              { name: "amount", label: t("amount"), type: "money" },
            ]}
            initial={{ toId: others[0]?.id ?? "", amount: "" }}
            endpoint={endpoint}
            method="PATCH"
            build={(v) => ({
              action: "move",
              version: envelope.version,
              month,
              amount: normalizeMoney(String(v.amount)),
              toId: v.toId,
            })}
            submitLabel={x("envelopeMove")}
            savingLabel={t("saving")}
            savedLabel={t("saved")}
            invalidLabel={t("invalidField")}
            reviewHref={review}
          />
        </MenuDialog>
      )}
      {dialog === "edit" && (
        <MenuDialog
          title={`${t("edit")}: ${envelope.name}`}
          fallbackFocus={fallback}
          onClose={() => setDialog(null)}
        >
          <DetailsForm
            id={`envelope-${envelope.id}`}
            categories={categories}
            initial={{
              name: envelope.name,
              categoryIds: envelope.categoryIds.join("|"),
            }}
            endpoint={endpoint}
            method="PATCH"
            build={(details) => ({
              action: "edit",
              version: envelope.version,
              ...details,
            })}
            submitLabel={t("saveChanges")}
          />
        </MenuDialog>
      )}
      {dialog === "archive" && (
        <ConfirmDialog
          open
          onOpenChange={(next) => {
            if (!next) setDialog(null);
          }}
          returnFocusRef={fallback}
          title={x("envelopeArchiveTitle", { name: envelope.name })}
          description={x("envelopeArchiveNote")}
          confirmLabel={t("archive")}
          error={
            error ? (
              <MutationError error={error} reviewHref={review} />
            ) : undefined
          }
          onConfirm={async () =>
            (await send(endpoint, "PATCH", {
              action: "archive",
              version: envelope.version,
              archived: true,
            })) ?? false
          }
          onComplete={() => router.refresh()}
        />
      )}
    </div>
  );
}

export function RestoreEnvelope({
  id,
  version,
}: {
  id: string;
  version: number;
}) {
  const t = useTranslations("Planning");
  return (
    <ActionButton
      endpoint={`/api/planning/envelopes/${id}`}
      body={{ action: "archive", version, archived: false }}
      label={t("restore")}
      reviewHref={review}
    />
  );
}
