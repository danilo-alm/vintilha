"use client";

import { inset } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { HelpPopover } from "@/components/ui/help-popover";
import {
  createContext,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ArrowRight, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Disclosure } from "@/components/ui/disclosure";
import { useFormDialog } from "@/components/ui/form-dialog-context";
import { MultiSelect } from "@/components/ui/multi-select";
import { Notice } from "@/components/ui/notice";
import { Select } from "@/components/ui/select";
import type { EntryDetails, Label } from "../domain/ledger";
import { statuses } from "../domain/ledger";
import { defaultLabelIcon } from "../domain/label-icon";
import { LabelIcon } from "./label-icon";
import { Modal } from "./modal";
import { MoneyValue } from "./money-value";
import { MutationError, useMutation } from "./mutation";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";

/** Limit of one batch on the server. */
const batchLimit = 500;

const SelectionContext = createContext<{
  selecting: boolean;
  chosen: ReadonlySet<string>;
  toggle: (id: string) => void;
  start: () => void;
  stop: () => void;
  selectAll: () => void;
  total: number;
  applied: { batchId: string; affected: number } | null;
  dismissApplied: () => void;
} | null>(null);

/**
 * Selection for the movements list. It stays out of the rows' way: without selection mode a row is
 * only its link, and the bar with the batch actions shows up only once something is selected.
 */
export function BatchSelection({
  entries,
  labels,
  selecting,
  onSelecting: setSelecting,
  children,
}: {
  entries: { id: string; currency: string }[];
  labels: Label[];
  /** Held by the page, whose own menu also starts it. */
  selecting: boolean;
  onSelecting: (selecting: boolean) => void;
  children: ReactNode;
}) {
  const x = useTranslations("LedgerExtras");
  const ids = useMemo(() => entries.map((entry) => entry.id), [entries]);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [editing, setEditing] = useState(false);
  const [applied, setApplied] = useState<{
    batchId: string;
    affected: number;
  } | null>(null);
  // A record that left the list after a refresh cannot stay selected.
  const chosen = useMemo(
    () => new Set(ids.filter((id) => picked.has(id))),
    [ids, picked],
  );
  const stop = () => {
    setSelecting(false);
    setPicked(new Set());
  };
  return (
    <SelectionContext
      value={{
        selecting,
        chosen,
        total: ids.length,
        toggle: (id) =>
          setPicked((current) => {
            const next = new Set(current);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
          }),
        start: () => {
          setApplied(null);
          setSelecting(true);
        },
        stop,
        selectAll: () =>
          setPicked(
            chosen.size >= Math.min(ids.length, batchLimit)
              ? new Set()
              : new Set(ids.slice(0, batchLimit)),
          ),
        applied,
        dismissApplied: () => setApplied(null),
      }}
    >
      <div
        data-selecting={selecting || undefined}
        className="group/batch contents"
      >
        {children}
      </div>
      {selecting && chosen.size > 0 && (
        <div
          role="toolbar"
          aria-label={x("batchToolbar")}
          className="sticky bottom-[calc(var(--bottom-bar)+0.75rem)] z-20 mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 rounded-xl border border-divider bg-card px-4 py-3 shadow-lg shadow-black/10"
        >
          <p className="min-w-0 flex-1 basis-60 text-sm leading-5 text-muted-foreground">
            {x("batchFormNote")}
          </p>
          <div className="flex items-center gap-2 max-sm:w-full">
            <Button
              variant="text"
              className="px-2"
              onClick={() => setPicked(new Set())}
            >
              {x("batchClear")}
            </Button>
            <Button className="max-sm:flex-1" onClick={() => setEditing(true)}>
              {x("batchTitle", { count: chosen.size })}
            </Button>
          </div>
        </div>
      )}
      {editing && (
        <Modal
          title={x("batchTitle", { count: chosen.size })}
          size="lg"
          onClose={() => setEditing(false)}
        >
          <BatchForm
            ids={[...chosen]}
            entries={entries}
            labels={labels}
            onApplied={(result) => {
              setEditing(false);
              stop();
              setApplied(result);
            }}
          />
        </Modal>
      )}
    </SelectionContext>
  );
}

export function useSelection() {
  return useContext(SelectionContext);
}

/** Enters or leaves selection mode, on the line of the count. */
export function BatchToggle({ className }: { className?: string }) {
  const x = useTranslations("LedgerExtras");
  const selection = useSelection();
  if (!selection || selection.total === 0) return null;
  if (!selection.selecting)
    return (
      <Button
        variant="text"
        size="sm"
        className={className}
        onClick={selection.start}
      >
        {x("batchStart")}
      </Button>
    );
  return (
    <div className={cn("flex items-center gap-4", className)}>
      <BatchAll />
      <Button variant="text" size="sm" onClick={selection.stop}>
        {x("batchStop")}
      </Button>
    </div>
  );
}

function BatchAll() {
  const x = useTranslations("LedgerExtras");
  const selection = useSelection()!;
  const count = Math.min(selection.total, batchLimit);
  return (
    <Button variant="text" size="sm" onClick={selection.selectAll}>
      {x(selection.chosen.size >= count ? "batchNone" : "batchAll", { count })}
    </Button>
  );
}

/** On a phone the selection takes the top of the page: how many, and the way out. */
export function BatchHead() {
  const x = useTranslations("LedgerExtras");
  const selection = useSelection();
  if (!selection?.selecting) return null;
  return (
    <div className="mb-3 sm:hidden">
      <div className="flex min-h-12 items-center justify-between gap-3">
        <p aria-live="polite" className="text-2xl leading-8 font-semibold">
          {x("batchSelected", { count: selection.chosen.size })}
        </p>
        <Button variant="text" onClick={selection.stop}>
          {x("batchStop")}
        </Button>
      </div>
      <BatchAll />
    </div>
  );
}

/** The row's icon, replaced by a checkbox in selection mode, which shows it at every width. */
export function SelectableLeading({
  enabled,
  id,
  label,
  className,
  children,
}: {
  enabled: boolean;
  id: string;
  label: string;
  /** Of the icon alone: where it is not needed, it takes no room. */
  className?: string;
  children: ReactNode;
}) {
  const x = useTranslations("LedgerExtras");
  const selection = useSelection();
  if (!enabled || !selection?.selecting)
    return <div className={cn("shrink-0", className)}>{children}</div>;
  const checked = selection.chosen.has(id);
  return (
    <label className="entry-choice relative z-10 -my-3 -ms-3 -me-2 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-control hover:bg-subtle">
      <span className="sr-only">{x("batchSelectRow", { name: label })}</span>
      <Checkbox
        checked={checked}
        disabled={!checked && selection.chosen.size >= batchLimit}
        onChange={() => selection.toggle(id)}
      />
    </label>
  );
}

/** Result of the last batch, with the undo that is only offered right after applying. */
export function BatchAppliedNotice() {
  const x = useTranslations("LedgerExtras");
  const router = useRouter();
  const selection = useSelection();
  const { send, pending, error } = useMutation();
  const [undone, setUndone] = useState<number | null>(null);
  if (undone !== null)
    return (
      <Notice className="mb-2">{x("batchUndone", { count: undone })}</Notice>
    );
  if (!selection?.applied) return null;
  const { batchId, affected } = selection.applied;
  return (
    <div className="mb-2 space-y-2">
      <Notice>
        <span className="me-2">{x("batchApplied", { count: affected })}</span>
        {affected > 0 && (
          <Button
            variant="outline"
            size="sm"
            disabled={pending}
            aria-busy={pending}
            onClick={async () => {
              const result = await send(
                `/api/ledger/batch/${batchId}/undo`,
                "POST",
                {},
              );
              if (result) {
                setUndone(result.restored);
                selection.dismissApplied();
                router.refresh();
              }
            }}
          >
            <Undo2 aria-hidden="true" />
            {x("batchUndo")}
          </Button>
        )}
      </Notice>
      {error === "conflict" ? (
        <Notice tone="danger" role="alert">
          {x("batchUndoConflict")}
        </Notice>
      ) : (
        <MutationError error={error} />
      )}
    </div>
  );
}

type Snapshot = Pick<
  EntryDetails,
  "categoryId" | "tagIds" | "payee" | "status"
>;
interface PreviewItem {
  id: string;
  version: number;
  description: string;
  date: string;
  amount: string;
  reconciled: boolean;
  before: Snapshot;
  after: Snapshot;
  changed: boolean;
}
interface Preview {
  items: PreviewItem[];
  affected: number;
  unchanged: number;
}
type Change = {
  categoryId?: string | null;
  addTagIds?: string[];
  removeTagIds?: string[];
  payee?: string;
  status?: EntryDetails["status"];
};

const keep = "__keep";
const clear = "__clear";

function BatchForm({
  ids,
  entries,
  labels,
  onApplied,
}: {
  ids: string[];
  entries: { id: string; currency: string }[];
  labels: Label[];
  onApplied: (result: { batchId: string; affected: number }) => void;
}) {
  const t = useTranslations("LedgerFlow");
  const x = useTranslations("LedgerExtras");
  const locale = useLocale();
  const router = useRouter();
  const dialog = useFormDialog();
  const mutation = useMutation();
  const [category, setCategory] = useState(keep);
  const [addTags, setAddTags] = useState<string[]>([]);
  const [removeTags, setRemoveTags] = useState<string[]>([]);
  const [payee, setPayee] = useState("");
  const [status, setStatus] = useState(keep);
  const [nothing, setNothing] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const requestId = useRef("");
  const change = useRef<Change>({});

  const tags = labels.filter((label) => label.type === "tag");
  const tagOptions = tags.map((label) => ({
    value: label.id,
    label: label.name,
    icon: <LabelIcon icon={label.icon ?? defaultLabelIcon(label.type)} />,
  }));
  const nameOf = (id: string | null) =>
    labels.find((label) => label.id === id)?.name ?? t("uncategorized");
  const currencyOf = (id: string) =>
    entries.find((entry) => entry.id === id)?.currency ?? "BRL";
  const day = (value: string) =>
    new Intl.DateTimeFormat(locale, {
      timeZone: "UTC",
      dateStyle: "medium",
    }).format(new Date(`${value}T00:00:00Z`));

  async function requestPreview(next: Change) {
    const result = await mutation.send("/api/ledger/batch/preview", "POST", {
      ids,
      change: next,
    });
    if (result) {
      change.current = next;
      requestId.current = crypto.randomUUID();
      setPreview(result);
    }
  }

  if (preview) {
    const changed = preview.items.filter((item) => item.changed);
    const same = preview.items.filter((item) => !item.changed);
    return (
      <div className="space-y-3.5">
        <dl className="grid grid-cols-2 gap-2">
          <div className="rounded-lg bg-primary-soft px-3 py-2">
            <dt className="text-xs leading-4 text-muted-foreground">
              {x("batchWillChange")}
            </dt>
            <dd className="text-lg leading-6 font-semibold tabular-nums">
              {preview.affected}
            </dd>
          </div>
          <div className="rounded-lg bg-subtle px-3 py-2">
            <dt className="text-xs leading-4 text-muted-foreground">
              {x("batchWontChange")}
            </dt>
            <dd className="text-lg leading-6 font-semibold tabular-nums">
              {preview.unchanged}
            </dd>
          </div>
        </dl>
        {changed.length > 0 ? (
          <ul className={cn(inset, "rows [--row-inset:0.75rem]")}>
            {changed.map((item) => {
              const rows: { label: string; from: string; to: string }[] = [];
              if (item.before.categoryId !== item.after.categoryId)
                rows.push({
                  label: t("categoryId"),
                  from: nameOf(item.before.categoryId),
                  to: nameOf(item.after.categoryId),
                });
              if (item.before.tagIds.join() !== item.after.tagIds.join()) {
                const names = (list: string[]) =>
                  list.map(nameOf).join(", ") || x("ruleNoTags");
                rows.push({
                  label: t("tags"),
                  from: names(item.before.tagIds),
                  to: names(item.after.tagIds),
                });
              }
              if (item.before.payee !== item.after.payee)
                rows.push({
                  label: t("payee"),
                  from: item.before.payee || t("none"),
                  to: item.after.payee,
                });
              if (item.before.status !== item.after.status)
                rows.push({
                  label: t("status"),
                  from: t(item.before.status),
                  to: t(item.after.status),
                });
              return (
                <li key={item.id} className="min-w-0 px-3 py-2.5">
                  <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3">
                    <p className="min-w-0 text-[13px] leading-5 font-medium [overflow-wrap:anywhere]">
                      {item.description}
                    </p>
                    <p className="text-xs leading-5 text-muted-foreground tabular-nums">
                      {day(item.date)} ·{" "}
                      <MoneyValue
                        value={item.amount}
                        currency={currencyOf(item.id)}
                      />
                    </p>
                  </div>
                  <ul className="mt-1 space-y-0.5">
                    {rows.map((row) => (
                      <li
                        key={row.label}
                        className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-xs leading-4"
                      >
                        <span className="text-muted-foreground">
                          {row.label}:
                        </span>
                        <span className="sr-only">{x("batchBefore")}</span>
                        <span className="text-muted-foreground [overflow-wrap:anywhere]">
                          {row.from}
                        </span>
                        <ArrowRight
                          aria-hidden="true"
                          className="size-3 shrink-0 text-muted-foreground"
                        />
                        <span className="sr-only">{x("batchAfter")}</span>
                        <span className="font-medium [overflow-wrap:anywhere]">
                          {row.to}
                        </span>
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
          </ul>
        ) : (
          <Notice>{x("batchNothingToApply")}</Notice>
        )}
        {same.length > 0 && (
          <Disclosure
            summary={x("batchUnchangedList", { count: same.length })}
            className="[&>summary]:text-foreground"
          >
            <ul className="space-y-1 pb-1">
              {same.map((item) => (
                <li
                  key={item.id}
                  className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 text-xs leading-4"
                >
                  <span className="min-w-0 [overflow-wrap:anywhere]">
                    {item.description}
                  </span>
                  <span className="text-muted-foreground">
                    {x(
                      item.reconciled ? "batchSkipReconciled" : "batchSkipSame",
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </Disclosure>
        )}
        {mutation.error === "conflict" ? (
          <Notice tone="danger" role="alert">
            {x("batchConflict")}{" "}
            <button
              type="button"
              className="font-medium underline"
              onClick={() => void requestPreview(change.current)}
            >
              {x("batchRedoPreview")}
            </button>
          </Notice>
        ) : (
          <MutationError error={mutation.error} />
        )}
        <div className="action-row flex flex-wrap justify-end gap-2 border-t border-divider pt-3.5">
          <Button
            variant="outline"
            disabled={mutation.pending}
            onClick={() => setPreview(null)}
          >
            {x("batchBack")}
          </Button>
          {preview.affected > 0 && (
            <Button
              disabled={mutation.pending}
              aria-busy={mutation.pending}
              onClick={async () => {
                const result = await mutation.send(
                  "/api/ledger/batch",
                  "POST",
                  {
                    requestId: requestId.current,
                    items: preview.items.map(({ id, version }) => ({
                      id,
                      version,
                    })),
                    change: change.current,
                  },
                );
                if (result) {
                  onApplied(result);
                  router.refresh();
                }
              }}
            >
              {x("batchApply", { count: preview.affected })}
            </Button>
          )}
        </div>
      </div>
    );
  }

  return (
    <form
      noValidate
      className="space-y-3.5"
      onSubmit={(event) => {
        event.preventDefault();
        const next: Change = {
          ...(category === keep
            ? {}
            : { categoryId: category === clear ? null : category }),
          ...(addTags.length ? { addTagIds: addTags } : {}),
          ...(removeTags.length ? { removeTagIds: removeTags } : {}),
          ...(payee.trim() ? { payee: payee.trim() } : {}),
          ...(status === keep
            ? {}
            : { status: status as EntryDetails["status"] }),
        };
        const empty = Object.keys(next).length === 0;
        setNothing(empty);
        if (!empty) void requestPreview(next);
      }}
    >
      <fieldset
        disabled={mutation.pending}
        className="grid gap-3.5 @container sm:grid-cols-2"
      >
        <legend className="sr-only">{x("batchFormLegend")}</legend>
        <Field
          id="batch-category"
          label={t("categoryId")}
          help={
            <HelpPopover label={t("categoryId")}>
              {x("batchFormNote")}
            </HelpPopover>
          }
        >
          <Select
            value={category}
            onValueChange={setCategory}
            options={[
              { value: keep, label: x("batchKeep") },
              {
                value: clear,
                label: t("uncategorized"),
                icon: <LabelIcon icon="uncategorized" />,
              },
              ...labels
                .filter((label) => label.type === "category")
                .map((label) => ({
                  value: label.id,
                  label: label.name,
                  icon: (
                    <LabelIcon
                      icon={label.icon ?? defaultLabelIcon(label.type)}
                    />
                  ),
                })),
            ]}
          />
        </Field>
        <Field id="batch-status" label={t("status")}>
          <Select
            value={status}
            onValueChange={setStatus}
            options={[
              { value: keep, label: x("batchKeep") },
              ...statuses.map((value) => ({ value, label: t(value) })),
            ]}
          />
        </Field>
        {tags.length > 0 && (
          <>
            <Field id="batch-add-tags" label={x("batchAddTags")}>
              <MultiSelect
                label={x("batchAddTags")}
                options={tagOptions}
                value={addTags}
                onChange={setAddTags}
                placeholder={x("batchKeep")}
                unit={x("batchTagsUnit")}
              />
            </Field>
            <Field id="batch-remove-tags" label={x("batchRemoveTags")}>
              <MultiSelect
                label={x("batchRemoveTags")}
                options={tagOptions}
                value={removeTags}
                onChange={setRemoveTags}
                placeholder={x("batchKeep")}
                unit={x("batchTagsUnit")}
                align="end"
              />
            </Field>
          </>
        )}
        <Field
          id="batch-payee"
          label={t("payee")}
          className="min-w-0 sm:col-span-2"
        >
          <Input
            maxLength={120}
            autoComplete="off"
            placeholder={x("batchKeep")}
            value={payee}
            onChange={(event) => setPayee(event.currentTarget.value)}
          />
        </Field>
      </fieldset>
      {nothing && (
        <p role="alert" className="text-[13px] text-danger">
          {x("batchChooseChange")}
        </p>
      )}
      <MutationError error={mutation.error} />
      <div className="action-row flex flex-wrap justify-end gap-2 border-t border-divider pt-3.5">
        <Button
          variant="outline"
          disabled={mutation.pending}
          onClick={dialog?.close}
        >
          {x("cancel")}
        </Button>
        <Button
          type="submit"
          disabled={mutation.pending}
          aria-busy={mutation.pending}
        >
          {x("batchPreview")}
        </Button>
      </div>
    </form>
  );
}
