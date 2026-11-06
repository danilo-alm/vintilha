"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useExitAnimation } from "@/lib/use-exit-animation";
import { labelIconKeys, type LabelIconKey } from "../domain/label-icon";
import { LabelIcon } from "./label-icon";

export function LabelIconPicker({
  value,
  onSelect,
  onClose,
}: {
  value: LabelIconKey;
  onSelect: (icon: LabelIconKey) => void;
  onClose: () => void;
}) {
  const t = useTranslations("LedgerFlow");
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null);
  const [closing, setClosing] = useState(false);
  useExitAnimation(dialog, closing, onClose);
  useEffect(() => {
    if (!dialog) return;
    const trigger = document.activeElement;
    dialog.showModal();
    dialog.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
    return () => {
      dialog.close();
      if (trigger instanceof HTMLElement)
        trigger.focus({ preventScroll: true });
    };
  }, [dialog]);
  return (
    <dialog
      ref={setDialog}
      data-state={closing ? "closing" : "open"}
      aria-labelledby="label-icon-picker-title"
      className="modal-backdrop motion-dialog fixed inset-y-0 left-[50vw] my-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100vw_-_2rem)] max-w-sm -translate-x-1/2 overflow-y-auto rounded-2xl border border-divider bg-card p-4 text-foreground shadow-xl"
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        setClosing(true);
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) setClosing(true);
      }}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 id="label-icon-picker-title" className="text-sm font-semibold">
          {t("chooseIcon")}
        </h3>
        <Button
          size="icon"
          variant="ghost"
          aria-label={t("closeIconPicker")}
          onClick={() => setClosing(true)}
        >
          <X aria-hidden="true" />
        </Button>
      </div>
      <div className="grid grid-cols-5 gap-2 sm:grid-cols-6">
        {labelIconKeys.map((icon) => (
          <button
            key={icon}
            type="button"
            aria-label={t(`icon_${icon}`)}
            title={t(`icon_${icon}`)}
            aria-pressed={value === icon}
            className="flex aspect-square min-h-11 items-center justify-center rounded-xl border border-divider bg-background transition-colors hover:border-primary hover:bg-primary-soft focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:text-primary"
            onClick={() => {
              onSelect(icon);
              setClosing(true);
            }}
          >
            <LabelIcon icon={icon} className="size-5" />
          </button>
        ))}
      </div>
    </dialog>
  );
}
