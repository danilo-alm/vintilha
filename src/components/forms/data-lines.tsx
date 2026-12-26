"use client";

import {
  useEffect,
  useEffectEvent,
  useId,
  useImperativeHandle,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from "react";
import { useTranslations } from "next-intl";
import { Check, ChevronDown, PencilLine, Plus } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { HelpPopover } from "@/components/ui/help-popover";
import { Select } from "@/components/ui/select";
import { dropDraft, keepDraft, readDraft } from "@/lib/flow-draft";
import { focusFirstInvalid } from "@/lib/focus-first-invalid";
import { useEntityStore } from "@/lib/private-query-client";
import { cn } from "@/lib/utils";
import { FieldControl } from "./field-control";
import {
  fieldIsInvalid,
  visibleFields,
  type Field,
  type Values,
} from "./fields";

export interface DataLine {
  id: string;
  label: string;
  /** What is known; null turns the line into an "add" button. */
  show: ReactNode | null;
  /** Without fields the line is only read. */
  fields?: readonly Field[];
  help?: string;
  /** Values the editor starts with, instead of the saved ones. */
  start?: Partial<Values>;
  /** Shown inside the editor, below the fields, for the values being typed. */
  extra?: (draft: Values, blocked: boolean) => ReactNode;
  /** The line cannot be saved yet, for a reason `extra` shows. */
  blocked?: (draft: Values) => boolean;
}
export interface DataToggle {
  id: string;
  label: string;
  icon: ReactNode;
  pressed: boolean;
  onToggle: () => void;
}

/** The line being changed: only what was typed, so nothing else goes back in time with it. */
type Editing = { line: string; typed: Partial<Values> };
/** Finishes the open line; `null` when it holds something wrong, which is then on the screen. */
export type SettleLines = { settle: () => Values | null };
export const linesDraft = (id: string) => `lines:${id}`;

/**
 * The data of one item, each one read as a line and changed alone. A choice opens its menu at once
 * and counts when made. Anything else turns into its field in place, with buttons to confirm and
 * cancel only when the line is saved for good by itself (`saves`). What is missing waits as a
 * button at the end, so nothing empty takes the place of what is known. What was typed in an open
 * line is never dropped in silence: it outlives closing the dialog, like the draft of a flow.
 */
export function DataLines({
  id,
  lines,
  values,
  toggles = [],
  problems,
  message,
  onSave,
  pending = false,
  onDraft,
  saves = false,
  end,
  className,
  ref,
}: {
  /** Also names the draft: one for each item. */
  id: string;
  lines: readonly DataLine[];
  values: Values;
  toggles?: readonly DataToggle[];
  /** Names of the fields the contract would refuse with these values. */
  problems: (candidate: Values) => readonly string[];
  /** What is wrong with a field, in words. */
  message: (field: string, candidate: Values) => string;
  /** Answers false when the change was not accepted: the line stays open. */
  onSave: (candidate: Values, line: string) => boolean | Promise<boolean>;

  pending?: boolean;
  /** Follows the open editor, for a reading that depends on what is being typed. */
  onDraft?: (candidate: Values | null) => void;
  /** Each line is saved for good by itself, so opening another never saves the one still open. */
  saves?: boolean;
  /** Closes the row of buttons, such as the one that saves the whole. */
  end?: ReactNode;
  className?: string;
  ref?: Ref<SettleLines>;
}) {
  const t = useTranslations("Steps");
  const store = useEntityStore();
  const [editing, setEditing] = useState<Editing | null>(
    () => readDraft<Editing>(store, linesDraft(id)) ?? null,
  );
  const [waiting, setWaiting] = useState(false);
  const editor = useRef<Editor>(null);
  const open = editing?.line;
  const candidateOf = ({ line, typed }: Editing) =>
    ({
      ...values,
      ...lines.find((item) => item.id === line)?.start,
      ...typed,
    }) as Values;
  const edit = (next: Editing | null) => {
    setWaiting(false);
    setEditing(next);
    if (next && Object.keys(next.typed).length)
      keepDraft(store, linesDraft(id), next);
    else dropDraft(store, linesDraft(id));
    onDraft?.(next && candidateOf(next));
  };
  const resume = useEffectEvent(() => {
    if (editing) onDraft?.(candidateOf(editing));
  });
  useEffect(() => resume(), []);
  const root = useRef<HTMLDivElement>(null);
  const returning = useRef<string | null>(null);
  useEffect(() => {
    if (open || !returning.current) return;
    const line = returning.current;
    returning.current = null;
    root.current
      ?.querySelector<HTMLElement>(`[data-line="${line}"] button`)
      ?.focus();
  });
  const close = (line: string) => {
    returning.current = line;
    edit(null);
  };
  const settle = () => {
    if (!editing || !editor.current) return values;
    const candidate = editor.current.check();
    if (candidate) {
      void onSave(candidate, editing.line);
      edit(null);
    }
    return candidate;
  };
  useImperativeHandle(ref, () => ({ settle }));
  const openLine = (line: string) => {
    if (editing && editor.current && Object.keys(editing.typed).length) {
      if (saves) {
        setWaiting(true);
        return editor.current.focus();
      }
      if (!settle()) return;
    }
    edit({ line, typed: {} });
  };
  // A choice the contract refused, said below its line.
  const [declined, setDeclined] = useState<{
    line: string;
    said: string;
  } | null>(null);
  const choose = async (line: DataLine, field: Field, value: string) => {
    const candidate = {
      ...values,
      ...line.start,
      [field.name]: value,
    } as Values;
    setDeclined(null);
    if (value === values[field.name]) return;
    // The choice asks for something else: both are answered in the open line.
    if (visibleFields(line.fields!, candidate).length > 1)
      return edit({ line: line.id, typed: { [field.name]: value } });
    if (problems(candidate).includes(field.name))
      return setDeclined({
        line: line.id,
        said: message(field.name, candidate),
      });
    // Chosen from a button that becomes a line: the focus goes along.
    if (line.show === null) returning.current = line.id;
    await onSave(candidate, line.id);
  };
  const shown = lines.filter(
    (line) => line.show !== null || (open === line.id && line.fields),
  );
  const missing = lines.filter(
    (line) => line.show === null && open !== line.id && line.fields,
  );
  return (
    <div ref={root} className={className}>
      <ul className="-mx-2 min-w-0">
        {shown.map((line) => (
          <li key={line.id} data-line={line.id}>
            {editing && open === line.id && line.fields ? (
              <LineEditor
                ref={editor}
                id={`${id}-${line.id}`}
                line={line}
                values={values}
                draft={candidateOf(editing)}
                waiting={waiting}
                problems={problems}
                message={message}
                pending={pending}
                saves={saves}
                onSettle={(candidate) => void onSave(candidate, line.id)}
                onType={(patch) =>
                  edit({
                    line: line.id,
                    typed: { ...editing.typed, ...patch },
                  })
                }
                onCancel={() => close(line.id)}
                onSave={async (candidate) => {
                  if (await onSave(candidate, line.id)) close(line.id);
                }}
              />
            ) : choiceOf(line, values) ? (
              <ChoiceLine
                line={line}
                field={choiceOf(line, values)!}
                values={values}
                pending={pending}
                error={declined?.line === line.id && declined.said}
                onChoose={(field, value) => void choose(line, field, value)}
              />
            ) : line.fields ? (
              <button
                type="button"
                disabled={pending}
                onClick={() => openLine(line.id)}
                className="flex min-h-12 w-full items-center gap-3 rounded-lg px-2 py-2 text-start transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed"
              >
                <LineText label={line.label}>{line.show}</LineText>{" "}
                <span className="sr-only">{t("change")}</span>
                <PencilLine
                  aria-hidden="true"
                  className="size-4 shrink-0 text-primary"
                />
              </button>
            ) : (
              <div className="flex min-h-12 items-center gap-3 px-2 py-2">
                <LineText label={line.label}>{line.show}</LineText>
                {line.help && (
                  <HelpPopover label={line.label}>{line.help}</HelpPopover>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      {(missing.length > 0 || toggles.length > 0 || end) && (
        <div className="col-span-full mt-2 flex flex-wrap items-center gap-1.5 @max-sm:[&_button]:px-2.5 @sm:gap-2">
          {(missing.length > 0 || toggles.length > 0) && (
            <div role="group" aria-label={t("add")} className="contents">
              {missing.map((line) => (
                <span key={line.id} data-line={line.id}>
                  {choiceOf(line, values) ? (
                    <Select
                      aria-label={line.label}
                      options={choiceOf(line, values)!.options}
                      value={String(values[choiceOf(line, values)!.name] ?? "")}
                      disabled={pending}
                      onValueChange={(value) =>
                        void choose(line, choiceOf(line, values)!, value)
                      }
                      className={buttonVariants({
                        variant: "soft",
                        size: "sm",
                      })}
                      trigger={
                        <>
                          <Plus aria-hidden="true" />
                          {line.label}
                        </>
                      }
                    />
                  ) : (
                    <Button
                      variant="soft"
                      size="sm"
                      disabled={pending}
                      onClick={() => openLine(line.id)}
                    >
                      <Plus aria-hidden="true" />
                      {line.label}
                    </Button>
                  )}
                </span>
              ))}
              {toggles.map((toggle) => (
                <Button
                  key={toggle.id}
                  variant={toggle.pressed ? "soft" : "outline"}
                  size="sm"
                  aria-pressed={toggle.pressed}
                  disabled={pending}
                  onClick={toggle.onToggle}
                >
                  {toggle.pressed ? <Check aria-hidden="true" /> : toggle.icon}
                  {toggle.label}
                </Button>
              ))}
            </div>
          )}
          {end && <div className="ms-auto">{end}</div>}
        </div>
      )}
    </div>
  );
}

type ChoiceField = Extract<Field, { type: "select" }>;
/** The only thing the line asks, when it is picked from a list: its menu opens straight away. */
function choiceOf(line: DataLine, values: Values): ChoiceField | null {
  if (!line.fields || line.extra || line.blocked) return null;
  const [field, ...others] = visibleFields(line.fields, values);
  return field?.type === "select" && !others.length ? field : null;
}

function ChoiceLine({
  line,
  field,
  values,
  pending,
  error,
  onChoose,
}: {
  line: DataLine;
  field: ChoiceField;
  values: Values;
  pending: boolean;
  error: string | false;
  onChoose: (field: ChoiceField, value: string) => void;
}) {
  const id = useId();
  return (
    <>
      <div className="relative">
        <Select
          aria-label={line.label}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? id : undefined}
          options={field.options}
          value={String(values[field.name] ?? "")}
          disabled={pending}
          onValueChange={(value) => onChoose(field, value)}
          className={cn(
            "flex min-h-12 w-full items-center gap-3 rounded-lg px-2 py-2 text-start transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed data-[state=open]:bg-subtle",
            field.hint && "[&>svg]:ms-9",
          )}
          trigger={
            <>
              <LineText label={line.label}>{line.show}</LineText>
              <ChevronDown
                aria-hidden="true"
                className="size-4 shrink-0 text-primary"
              />
            </>
          }
        />
        {field.hint && (
          <span className="absolute end-7 top-1/2 flex -translate-y-1/2">
            <HelpPopover label={line.label}>{field.hint}</HelpPopover>
          </span>
        )}
      </div>
      {error && (
        <FieldError id={id} className="px-2 pb-2">
          {error}
        </FieldError>
      )}
    </>
  );
}

/** A name and what is known about it, side by side where they fit. */
export function LineText({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <span className="grid min-w-0 flex-1 gap-x-3 @sm:grid-cols-[7rem_minmax(0,1fr)] @sm:items-center">
      <span className="text-[13px] leading-5 text-muted-foreground">
        {label}
      </span>
      {/* The spaces separate name, value and action for a screen reader. */}{" "}
      <span className="min-w-0 text-sm leading-5 font-medium [overflow-wrap:anywhere]">
        {children}
      </span>
    </span>
  );
}

type Editor = { check: () => Values | null; focus: () => void };

function LineEditor({
  ref,
  id,
  line,
  values,
  draft,
  waiting,
  problems,
  message,
  pending,
  saves,
  onType,
  onCancel,
  onSettle,
  onSave,
}: {
  ref: Ref<Editor>;
  id: string;
  line: DataLine;
  values: Values;
  draft: Values;
  /** The person tried to open another line with this one unfinished. */
  waiting: boolean;
  problems: (candidate: Values) => readonly string[];
  message: (field: string, candidate: Values) => string;
  pending: boolean;
  /** Saved for good by itself, so it is confirmed or cancelled here. */
  saves: boolean;
  onType: (patch: Partial<Values>) => void;
  onCancel: () => void;
  /** What is typed already counts, and the line stays open. */
  onSettle: (candidate: Values) => void;
  onSave: (candidate: Values) => void;
}) {
  const t = useTranslations("Steps");
  const generated = useId();
  const form = useRef<HTMLFormElement>(null);
  const [bad, setBad] = useState<readonly string[]>([]);
  const [held, setHeld] = useState(false);
  const focus = () =>
    form.current
      ?.querySelector<HTMLElement>(
        'input:not([type="hidden"]), [role="combobox"]',
      )
      ?.focus();
  useEffect(() => focus(), []);
  const fields = visibleFields(line.fields!, draft);
  const check = (lead = true) => {
    const refused = problems(draft);
    const wrong = fields
      .filter(
        (field) =>
          fieldIsInvalid(field, draft[field.name]) ||
          refused.includes(field.name),
      )
      .map(({ name }) => name);
    const blocked = !wrong.length && !!line.blocked?.(draft);
    setBad(wrong);
    setHeld(blocked);
    if (!wrong.length && !blocked) return draft;
    if (!lead) return null;
    const around = form.current!.closest("details");
    if (around) around.open = true;
    if (wrong.length) focusFirstInvalid(form.current!);
    return null;
  };
  useImperativeHandle(ref, () => ({ check, focus }));
  const changed = Object.keys(draft).some(
    (name) => draft[name] !== values[name],
  );
  return (
    <form
      ref={form}
      noValidate
      className="my-1 rounded-lg bg-subtle/60 p-3"
      onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (!check()) return;
        if (!changed) return onCancel();
        onSave(draft);
      }}
      onBlur={(event) => {
        if (
          saves ||
          !changed ||
          event.currentTarget.contains(event.relatedTarget)
        )
          return;
        const candidate = check(false);
        if (candidate) onSettle(candidate);
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || event.defaultPrevented) return;
        // Leaves the line, not the dialog around it.
        event.preventDefault();
        event.stopPropagation();
        onCancel();
      }}
    >
      <fieldset disabled={pending} className="min-w-0 space-y-3">
        <legend className="sr-only">{line.label}</legend>
        {fields.map((field) => (
          <FieldControl
            key={field.name}
            id={`${id}-${field.name}-${generated}`}
            field={field}
            value={draft[field.name]}
            error={bad.includes(field.name) && message(field.name, draft)}
            onChange={(value) => onType({ [field.name]: value })}
          />
        ))}
        {line.extra?.(draft, held)}
        {waiting && (
          <p role="alert" className="text-[13px] leading-5 font-medium">
            {t("finishLine")}
          </p>
        )}
        {saves ? (
          <div className="action-row flex flex-wrap justify-end gap-2">
            <Button variant="outline" size="sm" onClick={onCancel}>
              {t("cancel")}
            </Button>
            <Button type="submit" size="sm" aria-busy={pending}>
              {t(pending ? "saving" : "save")}
            </Button>
          </div>
        ) : (
          // Enter closes the line, even with more than one field.
          <button type="submit" hidden />
        )}
      </fieldset>
    </form>
  );
}

/** Says next to the lines that the change was saved; the page's own notice stays behind a dialog. */
export function LineSaved({ children }: { children: string | null }) {
  return (
    <p
      role="status"
      className={cn(
        "flex items-center gap-1.5 text-[13px] leading-5 text-success",
        children && "min-h-6",
      )}
    >
      {children && (
        <>
          <Check aria-hidden="true" className="size-4" />
          {children}
        </>
      )}
    </p>
  );
}
