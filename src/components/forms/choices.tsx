"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { moveAmongButtons } from "@/lib/move-among-buttons";
import { cn } from "@/lib/utils";

export interface Choice {
  value: string;
  label: string;
  /** Logo or icon; decorative, the name is always written. */
  mark?: ReactNode;
  /** What the option means, under its name. */
  note?: string;
  /** Known about the option, at the end of its row, such as an average. */
  detail?: ReactNode;
}
/** More than this and a list of names gains a search. */
const manyChoices = 8;
const plain = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

const option =
  "border border-input bg-card transition-[color,background-color,border-color,scale] duration-(--motion-press) hover:border-primary hover:bg-subtle active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-pressed:border-primary aria-pressed:bg-primary-soft disabled:cursor-not-allowed disabled:opacity-60";

/** One tap answers. Arrows walk the options and Tab goes past them. */
export function ChoiceGrid({
  label,
  choices,
  value,
  onChoose,
  searchable = choices.length > manyChoices,
  paired = false,
}: {
  label: string;
  choices: readonly Choice[];
  value?: string;
  onChoose: (value: string) => void;
  /** A long list of names has its own search, unless the screen already offers one. */
  searchable?: boolean;
  /** Short names stand two a row on a phone as well. */
  paired?: boolean;
}) {
  const t = useTranslations("Steps");
  const [query, setQuery] = useState("");
  const wanted = plain(query);
  const found = wanted
    ? choices.filter((choice) => plain(choice.label).includes(wanted))
    : choices;
  const chosen = found.findIndex((choice) => choice.value === value);
  const grid = (
    <div
      role="group"
      aria-label={label}
      onKeyDown={moveAmongButtons}
      className={cn(
        "grid gap-2 @md:grid-cols-2",
        paired ? "grid-cols-2 max-[22.4rem]:grid-cols-1" : "grid-cols-1",
      )}
    >
      {found.map((choice, index) => (
        <button
          key={choice.value}
          type="button"
          aria-pressed={index === chosen}
          tabIndex={index === Math.max(chosen, 0) ? 0 : -1}
          onClick={() => onChoose(choice.value)}
          className={cn(
            option,
            "flex min-h-14 min-w-0 items-center gap-3 rounded-lg px-3 py-2 text-start text-sm font-medium whitespace-normal",
          )}
        >
          {choice.mark}
          <span className="max-w-full min-w-0 [overflow-wrap:anywhere]">
            {choice.label}
            {choice.note && (
              <span className="block text-[13px] leading-5 font-normal text-muted-foreground">
                {choice.note}
              </span>
            )}
          </span>
          {choice.detail && (
            <>
              {" "}
              <span className="ms-auto shrink-0 text-[13px] leading-5 font-normal text-muted-foreground tabular-nums">
                {choice.detail}
              </span>
            </>
          )}
        </button>
      ))}
    </div>
  );
  if (!searchable) return grid;
  return (
    <ChoiceSearch
      label={t("search")}
      query={query}
      onQuery={setQuery}
      only={found.length === 1 ? found[0] : undefined}
      onChoose={onChoose}
      status={found.length === 0 ? t("noChoice") : null}
    >
      {grid}
    </ChoiceSearch>
  );
}

/** Names one under the other, two a row where there is room; `fixed` stays in sight at the foot. */
export function ChoiceRows({
  label,
  choices,
  value,
  fixed,
  onChoose,
}: {
  label: string;
  choices: readonly Choice[];
  value?: string;
  /** The way out of the list, always in view while the rest scrolls. */
  fixed?: Choice;
  onChoose: (value: string) => void;
}) {
  const all = fixed ? [...choices, fixed] : choices;
  const chosen = all.findIndex((choice) => choice.value === value);
  const row = (choice: Choice, index: number) => (
    <button
      key={choice.value}
      type="button"
      aria-pressed={index === chosen}
      tabIndex={index === Math.max(chosen, 0) ? 0 : -1}
      onClick={() => onChoose(choice.value)}
      className={cn(
        "flex min-h-13.5 w-full min-w-0 items-center gap-3 rounded-lg px-2 py-1.5 text-start text-[15px] leading-5 font-medium transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring aria-pressed:bg-primary-soft aria-pressed:text-primary disabled:cursor-not-allowed",
        choice !== fixed &&
          "relative after:absolute after:inset-x-2 after:bottom-0 after:border-b after:border-divider",
      )}
    >
      {choice.mark}
      <span className="min-w-0 [overflow-wrap:anywhere]">
        {choice.label}
        {choice.note && (
          <span className="block text-[13px] leading-[1.125rem] font-normal text-muted-foreground">
            {choice.note}
          </span>
        )}
      </span>
    </button>
  );
  return (
    <div role="group" aria-label={label} onKeyDown={moveAmongButtons}>
      {choices.length > 0 && (
        <div
          className={cn(
            "-mx-2 grid grid-cols-1 content-start gap-x-6 @md:grid-cols-2",
            choices.length > manyChoices &&
              "max-h-[min(20rem,44dvh)] scroll-pb-10 overflow-y-auto overscroll-contain mask-[linear-gradient(to_bottom,#000_calc(100%-2.5rem),transparent)] pb-8",
          )}
        >
          {choices.map(row)}
        </div>
      )}
      {fixed && (
        <div className="-mx-4 -mb-2 border-t border-divider px-2 pt-2 sm:-mx-7 sm:px-5">
          {row(fixed, all.length - 1)}
        </div>
      )}
    </div>
  );
}

/** A name to type over the options it leaves; Enter takes the only one left. */
export function ChoiceSearch({
  label,
  query,
  onQuery,
  only,
  onChoose,
  status,
  children,
}: {
  label: string;
  query: string;
  onQuery: (query: string) => void;
  only?: Choice;
  onChoose: (value: string) => void;
  /** Said when the name leaves nothing. */
  status: string | null;
  children: ReactNode;
}) {
  return (
    <form
      noValidate
      // On a phone the dialog grows from the bottom: fewer options must not take the search with them.
      className={cn(query && "max-sm:min-h-[60dvh]")}
      onSubmit={(event) => {
        event.preventDefault();
        if (only) onChoose(only.value);
      }}
    >
      <Input
        type="search"
        leading={<Search aria-hidden="true" />}
        className="mb-3"
        aria-label={label}
        placeholder={label}
        autoComplete="off"
        value={query}
        onChange={(event) => onQuery(event.target.value)}
      />
      <p
        role="status"
        className={cn(
          "text-[13px] leading-5 text-muted-foreground",
          status && "mb-3",
        )}
      >
        {status}
      </p>
      {children}
    </form>
  );
}

/** The days of a month that repeats: no weekday, because it changes every month. */
export function DayGrid({
  label,
  value,
  note,
  onChoose,
}: {
  label: string;
  value?: number;
  /** Another day already chosen, written on its cell. */
  note?: { day: number; label: string };
  onChoose: (day: number) => void;
}) {
  const t = useTranslations("Steps");
  return (
    <div
      role="group"
      aria-label={label}
      onKeyDown={moveAmongButtons}
      className="grid grid-cols-7 gap-1"
    >
      {Array.from({ length: 31 }, (_, index) => index + 1).map((day) => {
        const other = note?.day === day ? note.label : null;
        return (
          <button
            key={day}
            type="button"
            aria-pressed={day === value}
            aria-label={
              other ? t("dayNoted", { day, note: other }) : t("day", { day })
            }
            tabIndex={day === (value ?? 1) ? 0 : -1}
            onClick={() => onChoose(day)}
            className={cn(
              "flex h-11 min-w-0 flex-col items-center justify-center rounded-md border border-transparent bg-subtle/60 text-sm leading-4 font-medium tabular-nums transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring aria-pressed:bg-primary aria-pressed:text-primary-foreground forced-colors:border-[ButtonBorder]",
              other && "border-primary bg-primary-soft text-primary",
            )}
          >
            {day}
            {other && (
              <span aria-hidden="true" className="text-[11px] leading-3">
                {other}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
