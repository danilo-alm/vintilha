"use client";

import { HelpPopover } from "@/components/ui/help-popover";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Bookmark, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FormDialog, useFormDialog } from "@/components/ui/form-dialog";
import { cn } from "@/lib/utils";
import type { Filters } from "../contracts/validation";
import { MutationError, useMutation } from "./mutation";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { focusFirstInvalid } from "@/lib/focus-first-invalid";

export interface SavedViewLink {
  id: string;
  name: string;
  href: string;
  active: boolean;
}

function SaveViewForm({ filters }: { filters: Filters }) {
  const x = useTranslations("LedgerExtras");
  const dialog = useFormDialog();
  const router = useRouter();
  const { send, pending, error } = useMutation();
  const [invalid, setInvalid] = useState(false);
  return (
    <form
      noValidate
      className="space-y-3.5"
      onSubmit={async (event) => {
        event.preventDefault();
        const name = String(
          new FormData(event.currentTarget).get("name") ?? "",
        ).trim();
        setInvalid(!name);
        if (!name) {
          focusFirstInvalid(event.currentTarget);
          return;
        }
        if (await send("/api/ledger/views", "POST", { name, filters })) {
          dialog?.complete();
          router.refresh();
        }
      }}
    >
      <Field
        id="view-name"
        label={x("viewName")}
        help={<HelpPopover label={x("viewName")}>{x("viewNote")}</HelpPopover>}
      >
        <Input
          name="name"
          maxLength={60}
          autoComplete="off"
          placeholder={x("viewNamePlaceholder")}
          aria-invalid={invalid}
        />
      </Field>
      {error === "conflict" ? (
        <p role="alert" className="text-[13px] text-danger">
          {x("viewDuplicate")}
        </p>
      ) : (
        <MutationError error={error} />
      )}
      <div className="action-row flex flex-wrap justify-end gap-2 border-t border-divider pt-3.5">
        <Button variant="outline" disabled={pending} onClick={dialog?.close}>
          {x("cancel")}
        </Button>
        <Button type="submit" disabled={pending} aria-busy={pending}>
          {x("viewSave")}
        </Button>
      </div>
    </form>
  );
}

/** Shortcuts next to the quick filters: applying one is a link, removing it a small separate action. */
export function SavedViews({
  views,
  filters,
  canSave,
}: {
  views: SavedViewLink[];
  filters: Filters;
  canSave: boolean;
}) {
  const x = useTranslations("LedgerExtras");
  const router = useRouter();
  const { send, error } = useMutation();
  const done = useTranslations("Shared");
  const [removing, setRemoving] = useState<SavedViewLink | null>(null);
  return (
    <>
      {views.map((view) => (
        <span
          key={view.id}
          className={cn(
            "inline-flex max-w-full min-w-0 items-center rounded-control border",
            view.active
              ? "border-primary/40 bg-primary-soft text-primary"
              : "border-divider bg-card text-foreground",
          )}
        >
          <Link
            href={view.href}
            aria-current={view.active ? "true" : undefined}
            title={view.name}
            className="flex min-h-11 min-w-0 items-center gap-1.5 rounded-s-control ps-2.5 pe-1 text-[13px] font-medium hover:underline pointer-fine:min-h-8"
          >
            <Bookmark aria-hidden="true" className="size-3.5 shrink-0" />
            <span className="max-w-48 truncate">{view.name}</span>
          </Link>
          <button
            type="button"
            aria-label={x("viewDelete", { name: view.name })}
            className="flex size-11 shrink-0 items-center justify-center rounded-e-control text-muted-foreground transition-colors hover:bg-subtle hover:text-foreground pointer-fine:size-8"
            onClick={() => setRemoving(view)}
          >
            <X aria-hidden="true" className="size-3.5" />
          </button>
        </span>
      ))}
      {canSave && (
        <FormDialog
          title={x("viewSaveTitle")}
          triggerLabel={x("viewSaveAction")}
          triggerVariant="ghost"
        >
          <SaveViewForm filters={filters} />
        </FormDialog>
      )}
      {removing && (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) setRemoving(null);
          }}
          title={x("viewDeleteTitle", { name: removing.name })}
          description={x("viewDeleteNote")}
          confirmLabel={x("viewDeleteConfirm")}
          variant="danger"
          error={<MutationError error={error} />}
          onConfirm={async () =>
            (await send(`/api/ledger/views/${removing.id}`, "DELETE", {})) ??
            false
          }
          doneMessage={done("deleted")}
          onComplete={() => router.refresh()}
        />
      )}
    </>
  );
}
