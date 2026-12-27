"use client";

import { useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronDown } from "lucide-react";
import { ActionButton } from "@/components/forms/action-button";
import { IncomeIcon } from "@/components/icons";
import { Card } from "@/components/ui/card";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { cn } from "@/lib/utils";
import { useDayMonth } from "@/lib/use-day-month";
import type { PayAccount } from "@/modules/cards/components/pay-accounts";
import { BlockTitle } from "@/modules/overview/components/home-blocks";
import { LabelIcon } from "@/modules/transactions/components/label-icon";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import type { LabelIconKey } from "@/modules/transactions/domain/label-icon";
import type { Occurrence, Recurrence } from "../domain/recurrence";
import { MenuDialog } from "./menu-dialog";
import { RecurrenceEditor } from "./recurrence-editor";

type Series = Omit<Recurrence, "exceptions" | "links">;
export interface SeriesItem {
  recurrence: Series;
  next: Pick<Occurrence, "date"> | null;
}

/** Everything that changes one series: its data, its terms from a date on, or a pause. */
function SeriesDialog({
  recurrence,
  accounts,
  categories,
  today,
}: {
  recurrence: Series;
  accounts: PayAccount[];
  categories: { id: string; name: string; icon: LabelIconKey }[];
  today: string;
}) {
  const t = useTranslations("Planning");
  const [mode, setMode] = useState<"edit" | "future">("edit");
  return (
    <>
      <SegmentedControl
        name={`series-${recurrence.id}`}
        aria-label={t("recurrences")}
        fill
        className="mb-4"
        options={[
          { value: "edit", label: t("edit") },
          { value: "future", label: t("changeUpcoming") },
        ]}
        value={mode}
        onValueChange={setMode}
      />
      <RecurrenceEditor
        key={mode}
        id={`${mode}-${recurrence.id}`}
        mode={mode}
        recurrence={recurrence}
        accounts={accounts}
        categories={categories}
        today={today}
      />
      {mode === "edit" && (
        <div className="mt-3 border-t border-divider pt-3">
          <ActionButton
            endpoint={`/api/planning/recurrences/${recurrence.id}`}
            body={{
              action: "setActive",
              version: recurrence.version,
              active: !recurrence.active,
            }}
            label={t(recurrence.active ? "pause" : "reactivate")}
            reviewHref="/app/planning/agenda"
          />
        </div>
      )}
    </>
  );
}

/** The bills and the income that repeat, each one opening what can be changed in it. */
export function RecurrenceList({
  monthly,
  others,
  bills,
  accounts,
  categories,
  today,
}: {
  monthly: readonly SeriesItem[];
  others: readonly SeriesItem[];
  bills: string | null;
  accounts: PayAccount[];
  categories: { id: string; name: string; icon: LabelIconKey }[];
  today: string;
}) {
  const t = useTranslations("Planning");
  const p = useTranslations("Plans");
  const day = useDayMonth();
  const [opened, setOpened] = useState<string | null>(null);
  const [unfolded, setUnfolded] = useState(false);
  const content = useId();
  const button = useRef<HTMLElement | null>(null);
  const all = [...monthly, ...others];
  const current = all.find(({ recurrence }) => recurrence.id === opened);
  const row = ({ recurrence: r, next }: SeriesItem, usual: boolean) => {
    const icon = categories.find(({ id }) => id === r.categoryId)?.icon;
    const facts = usual
      ? p("everyMonthOn", { day: Number(r.startDate.slice(8)) })
      : [
          t("every", { interval: r.interval, unit: r.unit }),
          next && t("nextOn", { date: day(next.date) }),
        ]
          .filter(Boolean)
          .join(", ");
    return (
      <li key={r.id} className="border-b border-divider last:border-b-0">
        <button
          type="button"
          onClick={(event) => {
            button.current = event.currentTarget;
            setOpened(r.id);
          }}
          className="-mx-2 flex min-h-12.5 w-[calc(100%+1rem)] items-center gap-3 rounded-lg px-2 py-1.5 text-start transition-colors hover:bg-subtle/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
          {r.kind === "income" ? (
            <IncomeIcon
              aria-hidden="true"
              className="size-[19px] shrink-0 text-muted-foreground"
            />
          ) : (
            <LabelIcon
              icon={icon ?? "uncategorized"}
              className="size-[19px] text-muted-foreground"
            />
          )}
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] leading-5 font-medium [overflow-wrap:anywhere]">
              {r.name}
            </span>
            <span className="block text-[13px] leading-[1.125rem] text-muted-foreground">
              {facts}
              {r.amountType === "estimated" && `, ${p("estimatedLower")}`}
              {!r.active && `, ${t("pausedSeries")}`}
            </span>
          </span>
          <span
            className={cn(
              "shrink-0 text-[15px] leading-5 font-semibold",
              r.kind === "income" && "text-success",
            )}
          >
            <MoneyValue value={r.amount} />
          </span>
        </button>
      </li>
    );
  };
  return (
    <Card className="min-w-0 px-4 py-4.5 sm:px-5.5 sm:py-5">
      <section>
        {all.length > 0 && (
          // On a phone the list is one line until it is asked for.
          <h2 className="sm:hidden">
            <button
              type="button"
              aria-expanded={unfolded}
              aria-controls={content}
              onClick={() => setUnfolded(!unfolded)}
              className="-mx-2 -my-1.5 flex min-h-11 w-[calc(100%+1rem)] items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-start focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
            >
              <span className="min-w-0">
                <span className="block text-[17px] leading-[1.35rem] font-semibold">
                  {p("everyMonth")}
                </span>{" "}
                <span className="mt-0.5 block text-[13px] leading-[1.125rem] font-normal text-muted-foreground">
                  {bills ? (
                    <>
                      {p("fixedBills")} <MoneyValue value={bills} />
                    </>
                  ) : (
                    p("everyMonthNote")
                  )}
                </span>
              </span>
              <ChevronDown
                aria-hidden="true"
                className={cn(
                  "size-4 shrink-0 text-primary transition-transform",
                  unfolded && "rotate-180",
                )}
              />
            </button>
          </h2>
        )}
        <div className={cn(all.length > 0 && "max-sm:hidden")}>
          <BlockTitle
            title={p("everyMonth")}
            note={all.length > 0 ? p("everyMonthNote") : undefined}
          />
        </div>
        {all.length === 0 && (
          <p className="mt-2 text-[15px] leading-6 text-muted-foreground">
            {t("noRecurrences")}
          </p>
        )}
        <div
          id={content}
          className={cn(
            !unfolded && "max-sm:hidden",
            unfolded && "max-sm:mt-3",
          )}
        >
          <ul className="mt-1">{monthly.map((item) => row(item, true))}</ul>
          {bills && (
            <p className="flex items-baseline justify-between gap-3 border-t border-divider pt-3 text-[15px] leading-6 font-semibold">
              {p("fixedBills")}
              <MoneyValue value={bills} className="text-[17px]" />
            </p>
          )}
          {others.length > 0 && (
            <>
              {monthly.length > 0 && (
                <h3 className="mt-4 text-sm leading-5 font-semibold">
                  {p("otherSeries")}
                </h3>
              )}
              <ul>{others.map((item) => row(item, false))}</ul>
            </>
          )}
        </div>
      </section>
      {current && (
        <MenuDialog
          title={current.recurrence.name}
          size="lg"
          fallbackFocus={button}
          onClose={() => setOpened(null)}
        >
          <SeriesDialog
            recurrence={current.recurrence}
            accounts={accounts}
            categories={categories}
            today={today}
          />
        </MenuDialog>
      )}
    </Card>
  );
}
