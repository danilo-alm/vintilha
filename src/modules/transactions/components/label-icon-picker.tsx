"use client";

import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/search-input";
import { useExitAnimation } from "@/lib/use-exit-animation";
import { searchLabelIcons, type LabelIconKey } from "../domain/label-icon";
import { LabelIcon } from "./label-icon";

/** Arrows walk the icons, across groups; Tab enters and leaves them at a single one. */
function moveAmongIcons(event: KeyboardEvent<HTMLElement>) {
  const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[
    event.key
  ];
  if (!step || !(event.target instanceof HTMLButtonElement)) return;
  event.preventDefault();
  const from = event.target;
  const all = [
    ...event.currentTarget.querySelectorAll<HTMLButtonElement>("button"),
  ];
  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    all[all.indexOf(from) + step]?.focus();
    return;
  }
  // Group titles leave rows incomplete, so the neighbour above or below comes from the screen.
  const start = from.getBoundingClientRect();
  const ahead = all
    .map((button) => ({ button, box: button.getBoundingClientRect() }))
    .filter(({ box }) => (box.top - start.top) * step > 1);
  const row = (step > 0 ? ahead[0] : ahead.at(-1))?.box.top;
  ahead
    .filter(({ box }) => Math.abs(box.top - row!) < 1)
    .sort(
      (a, b) =>
        Math.abs(a.box.left - start.left) - Math.abs(b.box.left - start.left),
    )[0]
    ?.button.focus();
}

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
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState<LabelIconKey>(value);
  const groups = useMemo(
    () => searchLabelIcons(query, (icon) => t(`icon_${icon}`)),
    [query, t],
  );
  const shown = groups.flatMap(({ icons }) => icons);
  const tabStop =
    [focused, value].find((icon) => shown.includes(icon)) ?? shown[0];
  useExitAnimation(dialog, closing, onClose);
  useEffect(() => {
    if (!dialog) return;
    const trigger = document.activeElement;
    dialog.showModal();
    // The current icon, not the search: on a phone the keyboard would cover the choices.
    const current = dialog.querySelector<HTMLButtonElement>(
      '[aria-pressed="true"]',
    );
    current?.focus({ preventScroll: true });
    current?.scrollIntoView?.({ block: "center" });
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
      className="modal-backdrop motion-dialog fixed inset-y-0 left-[50vw] my-auto h-[calc(100dvh_-_2rem)] max-h-[36rem] w-[calc(100vw_-_2rem)] max-w-md -translate-x-1/2 flex-col overflow-hidden rounded-2xl border border-divider bg-card p-0 text-foreground shadow-xl open:flex"
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        setClosing(true);
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) setClosing(true);
      }}
    >
      <div className="space-y-3 border-b border-divider p-4">
        <div className="flex items-center justify-between gap-2">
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
        <SearchInput
          aria-label={t("searchIcons")}
          placeholder={t("searchIcons")}
          autoComplete="off"
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
        />
      </div>
      <div
        className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-4"
        onKeyDown={moveAmongIcons}
      >
        {groups.map(({ group, icons }) => (
          <section key={group} aria-labelledby={`label-icon-group-${group}`}>
            <h4
              id={`label-icon-group-${group}`}
              className="mb-2 text-xs font-medium text-muted-foreground"
            >
              {t(`iconGroup_${group}`)}
            </h4>
            <div className="grid grid-cols-5 gap-2 sm:grid-cols-7">
              {icons.map((icon) => (
                <button
                  key={icon}
                  type="button"
                  aria-label={t(`icon_${icon}`)}
                  title={t(`icon_${icon}`)}
                  aria-pressed={value === icon}
                  tabIndex={icon === tabStop ? 0 : -1}
                  className="flex aspect-square min-h-11 items-center justify-center rounded-xl border border-divider bg-background transition-colors hover:border-primary hover:bg-primary-soft focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:text-primary"
                  onFocus={() => setFocused(icon)}
                  onClick={() => {
                    onSelect(icon);
                    setClosing(true);
                  }}
                >
                  <LabelIcon icon={icon} className="size-5" />
                </button>
              ))}
            </div>
          </section>
        ))}
        <p role="status" className="text-sm text-muted-foreground">
          {shown.length === 0 && t("noIconFound")}
        </p>
      </div>
    </dialog>
  );
}
