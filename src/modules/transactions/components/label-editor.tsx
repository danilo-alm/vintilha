"use client";

import { HelpPopover } from "@/components/ui/help-popover";
import { useEffect, useState } from "react";
import { useExitAnimation } from "@/lib/use-exit-animation";
import { useTranslations } from "next-intl";
import { Check, Link2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Select } from "@/components/ui/select";
import type { Label } from "../domain/ledger";
import {
  categoryIconsInUse,
  defaultLabelIcon,
  suggestedLabelIcon,
  type LabelIconKey,
  type LabelType,
} from "../domain/label-icon";
import { MutationError, useMutation } from "./mutation";
import { LabelIcon } from "./label-icon";
import { LabelIconPicker } from "./label-icon-picker";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

export function LabelEditor({
  labels,
  type,
  label,
  usage = 0,
  onClose,
  onSaved,
  onRemoved,
}: {
  labels: Label[];
  type: LabelType;
  label?: Label;
  /** Records using this label. */
  usage?: number;
  onClose: () => void;
  onSaved: () => void;
  onRemoved?: (affected: number) => void;
}) {
  const t = useTranslations("LedgerFlow");
  const x = useTranslations("LedgerExtras");
  const mutation = useMutation();
  const removal = useMutation();
  const [replacementId, setReplacementId] = useState("");
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null);
  // What to tell the owner once the closing animation ends; set means closing.
  const [afterExit, setAfterExit] = useState<(() => void) | null>(null);
  const closing = afterExit !== null;
  const close = () => setAfterExit(() => onClose);
  useExitAnimation(dialog, closing, () => afterExit?.());
  const [name, setName] = useState(label?.name ?? "");
  const [chosenIcon, setIcon] = useState<LabelIconKey | null>(
    label ? (label.icon ?? defaultLabelIcon(type)) : null,
  );
  // Until the person picks one, a new category follows its name.
  const icon =
    chosenIcon ??
    (type === "category"
      ? suggestedLabelIcon(name, categoryIconsInUse(labels))
      : null) ??
    defaultLabelIcon(type);
  const sameIcon =
    type === "category" && icon !== defaultLabelIcon(type)
      ? labels.find(
          (item) =>
            item.type === "category" &&
            item.id !== label?.id &&
            item.icon === icon,
        )
      : undefined;
  const [parentId, setParentId] = useState(label?.parentId ?? "");
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const title = t(
    label
      ? type === "tag"
        ? "editTag"
        : "editCategory"
      : type === "tag"
        ? "newTag"
        : "newCategory",
  );
  const byId = new Map(labels.map((item) => [item.id, item]));
  // Do not offer the edited category or its descendants as a parent.
  const parents = labels.filter((item) => {
    if (item.type !== "category") return false;
    const seen = new Set<string>();
    let current: Label | undefined = item;
    while (current) {
      if (current.id === label?.id || seen.has(current.id)) return false;
      seen.add(current.id);
      current = byId.get(current.parentId ?? "");
    }
    return true;
  });

  useEffect(() => {
    if (!dialog) return;
    const trigger = document.activeElement;
    dialog.showModal();
    dialog.querySelector<HTMLInputElement>('input[name="name"]')?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      dialog.close();
      document.body.style.overflow = overflow;
      if (trigger instanceof HTMLElement)
        trigger.focus({ preventScroll: true });
    };
  }, [dialog]);

  return (
    <dialog
      ref={setDialog}
      data-state={closing ? "closing" : "open"}
      aria-labelledby="label-editor-title"
      className="modal-backdrop motion-sheet fixed inset-x-0 top-auto bottom-0 m-0 max-h-[calc(100dvh_-_1rem)] w-full max-w-none overflow-y-auto rounded-t-2xl border border-divider bg-card p-0 text-foreground shadow-xl sm:inset-0 sm:m-auto sm:max-h-[calc(100dvh_-_3rem)] sm:max-w-md sm:rounded-2xl"
      onCancel={(event) => {
        event.preventDefault();
        if (!mutation.pending) close();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && !mutation.pending) close();
      }}
    >
      <form
        method="post"
        onSubmit={async (event) => {
          event.preventDefault();
          if (iconPickerOpen) return;
          const details = {
            name: name.trim(),
            type,
            icon,
            parentId: type === "category" ? parentId || null : null,
          };
          const result = await mutation.send(
            `/api/ledger/labels${label ? `/${label.id}` : ""}`,
            label ? "PATCH" : "POST",
            label ? { version: label.version, details } : details,
          );
          if (result) setAfterExit(() => onSaved);
        }}
      >
        <div className="flex items-center justify-between gap-3 border-b border-divider px-5 py-4">
          <div className="flex min-w-0 items-center gap-1.5">
            <h2 id="label-editor-title" className="text-base font-semibold">
              {title}
            </h2>
            {type === "tag" && (
              <HelpPopover label={title}>{t("tagEditorNote")}</HelpPopover>
            )}
          </div>
          <Button
            size="icon"
            variant="ghost"
            aria-label={t("closeLabelEditor")}
            disabled={mutation.pending}
            onClick={close}
          >
            <X aria-hidden="true" />
          </Button>
        </div>
        <div className="space-y-5 p-5">
          <fieldset disabled={mutation.pending} className="space-y-5">
            <legend className="sr-only">{title}</legend>
            <div className="flex items-start gap-3">
              <div className="shrink-0">
                <span className="mb-1.5 block text-[13px] leading-5 font-medium">
                  {t("icon")}
                </span>
                <button
                  type="button"
                  aria-label={`${t("chooseIcon")}: ${t(`icon_${icon}`)}`}
                  title={t("chooseIcon")}
                  aria-haspopup="dialog"
                  aria-expanded={iconPickerOpen}
                  onClick={() => setIconPickerOpen(true)}
                  className="flex size-11 items-center justify-center rounded-control border border-input bg-primary-soft text-primary transition-colors hover:border-primary"
                >
                  <LabelIcon icon={icon} className="size-5" />
                </button>
              </div>
              <div className="min-w-0 flex-1">
                <Field id="label-name" label={t("name")}>
                  <Input
                    className="min-h-11 pointer-fine:min-h-11"
                    name="name"
                    required
                    maxLength={80}
                    value={name}
                    onChange={(event) => setName(event.currentTarget.value)}
                    placeholder={t(
                      type === "tag"
                        ? "tagNamePlaceholder"
                        : "categoryNamePlaceholder",
                    )}
                    autoComplete="off"
                  />
                </Field>
              </div>
            </div>
            {type === "category" && (
              <Field
                id="label-parent"
                label={t("parent")}
                help={
                  <HelpPopover label={t("parent")}>
                    {t("parentCategoryHint")}
                  </HelpPopover>
                }
              >
                <Select
                  name="parentId"
                  value={parentId}
                  onValueChange={setParentId}
                  portalContainer={dialog}
                  options={[
                    { value: "", label: t("noParentCategory") },
                    ...parents.map((item) => ({
                      value: item.id,
                      label: item.name,
                      icon: (
                        <LabelIcon
                          icon={item.icon ?? defaultLabelIcon(item.type)}
                        />
                      ),
                    })),
                  ]}
                />
              </Field>
            )}
            <div className="rounded-xl bg-background p-4">
              <p className="mb-2.5 text-xs font-medium text-muted-foreground">
                {t("labelPreview")}
              </p>
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className={`flex size-9 shrink-0 items-center justify-center rounded-lg bg-subtle text-foreground`}
                >
                  <LabelIcon icon={icon} />
                </span>
                <span className="min-w-0 text-sm font-medium break-words">
                  {name.trim() ||
                    t(type === "tag" ? "untitledTag" : "untitledCategory")}
                </span>
              </div>
              {sameIcon && (
                <p className="mt-2.5 text-xs leading-4 text-muted-foreground">
                  {t("iconInUse", { name: sameIcon.name })}
                </p>
              )}
            </div>
          </fieldset>
          {label && (
            <p className="flex items-start gap-2 text-xs leading-4 text-muted-foreground">
              <Link2 aria-hidden="true" className="size-3.5 shrink-0" />
              {t("labelReferencesKept")}
            </p>
          )}
          <MutationError
            error={mutation.error}
            reviewHref="/app/organization"
          />
        </div>
        <div className="action-row flex flex-wrap items-center justify-end gap-2 border-t border-divider bg-background px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {label && onRemoved && (
            <div className="me-auto">
              <ConfirmDialog<{ affected: number }>
                title={x(
                  type === "tag" ? "labelDeleteTag" : "labelDeleteCategory",
                  { name: label.name },
                )}
                description={x(
                  usage > 0 ? "labelDeleteInUse" : "labelDeleteUnused",
                  { count: usage },
                )}
                confirmLabel={x("labelDeleteConfirm")}
                variant="danger"
                triggerLabel={x("labelDelete")}
                triggerVariant="ghost"
                error={<MutationError error={removal.error} />}
                onConfirm={async () =>
                  (await removal.send(
                    `/api/ledger/labels/${label.id}`,
                    "DELETE",
                    {
                      version: label.version,
                      replacementId: replacementId || null,
                    },
                  )) ?? false
                }
                onComplete={(result) =>
                  setAfterExit(() => () => onRemoved(result.affected))
                }
              >
                {usage > 0 && (
                  <Field id="label-replacement" label={x("labelReplacement")}>
                    <Select
                      value={replacementId}
                      onValueChange={setReplacementId}
                      options={[
                        {
                          value: "",
                          label: x(
                            type === "tag"
                              ? "labelNoReplacementTag"
                              : "labelNoReplacementCategory",
                          ),
                        },
                        ...labels
                          .filter(
                            (item) =>
                              item.type === type && item.id !== label.id,
                          )
                          .map((item) => ({
                            value: item.id,
                            label: item.name,
                            icon: (
                              <LabelIcon
                                icon={item.icon ?? defaultLabelIcon(item.type)}
                              />
                            ),
                          })),
                      ]}
                    />
                  </Field>
                )}
              </ConfirmDialog>
            </div>
          )}
          <Button variant="outline" disabled={mutation.pending} onClick={close}>
            {t("cancel")}
          </Button>
          <Button
            type="submit"
            disabled={mutation.pending || !name.trim()}
            aria-busy={mutation.pending}
          >
            <Check aria-hidden="true" />
            {t(
              mutation.pending
                ? "saving"
                : label
                  ? "saveLabelChanges"
                  : type === "tag"
                    ? "createTag"
                    : "createCategory",
            )}
          </Button>
        </div>
      </form>
      {iconPickerOpen && (
        <LabelIconPicker
          value={icon}
          onClose={() => setIconPickerOpen(false)}
          onSelect={(next) => {
            setIcon(next);
            if (!name.trim()) setName(t(`icon_${next}`));
          }}
        />
      )}
    </dialog>
  );
}
