"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { IconTile } from "@/components/ui/icon-tile";
import { cn } from "@/lib/utils";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import type { AgendaItem } from "../application/planning";
import { agendaCategory, agendaStyle } from "./agenda-categories";
import { OccurrenceActions } from "./occurrence-actions";

const linkClass =
  "inline-flex min-h-11 items-center text-xs font-medium text-primary hover:underline pointer-fine:min-h-6";

/** One agenda event: identity and state beside the name, amount close by, then the next step. */
export function AgendaRow({
  item,
  today,
  version,
  accountName,
  accounts,
  debitOnly = false,
}: {
  item: AgendaItem;
  today: string;
  version: number;
  accountName: string;
  accounts: { id: string; nickname: string }[];
  /** The bill is due on another day; it is listed here because the money leaves today. */
  debitOnly?: boolean;
}) {
  const t = useTranslations("Planning");
  const x = useTranslations("PlanningExtras");
  const format = useFormatter();
  const day = (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), {
      dateStyle: "medium",
      timeZone: "UTC",
    });
  const { occurrence } = item;
  const category = debitOnly ? "debit" : agendaCategory(item);
  const { icon, tone } = agendaStyle[category];
  const overdue =
    occurrence?.status === "expected" && item.effectiveDate < today;
  return (
    <li className="flex min-w-0 items-start gap-3 px-4 py-2.5">
      <IconTile icon={icon} tone={tone} className="mt-0.5" />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-x-3">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5">
            <p className="min-w-0 text-[13px] leading-5 font-medium [overflow-wrap:anywhere]">
              {item.title}
            </p>
            {occurrence?.status === "realized" && (
              <Badge tone="success">{t("occ_realized")}</Badge>
            )}
            {overdue && <Badge tone="warning">{x("overdue")}</Badge>}
            {occurrence?.amountType === "estimated" &&
              occurrence.status === "expected" && (
                <Badge>{t("estimated")}</Badge>
              )}
          </div>
          {item.amount && (
            <p
              className={cn(
                "shrink-0 text-[13px] leading-5 font-semibold",
                item.kind === "income" && "text-success",
              )}
            >
              {item.kind === "income"
                ? "+"
                : item.kind === "expense"
                  ? "−"
                  : ""}
              <MoneyValue value={item.amount} />
            </p>
          )}
        </div>
        <p className="text-xs leading-4 text-muted-foreground [overflow-wrap:anywhere]">
          {debitOnly ? (
            x("debitToday", { date: day(item.date) })
          ) : (
            <>
              <time dateTime={item.date}>{day(item.date)}</time>
              {` · ${t(`type_${item.type}`)}`}
              {!item.onBusinessDay &&
                ` · ${t("debitedOn", { date: day(item.effectiveDate) })}`}
            </>
          )}
          {accountName && ` · ${accountName}`}
        </p>
        {occurrence && (
          <OccurrenceActions
            recurrenceId={item.refId}
            version={version}
            name={item.title}
            kind={occurrence.kind}
            date={item.date}
            dateLabel={day(item.date)}
            effectiveDate={item.effectiveDate}
            today={today}
            amount={occurrence.amount}
            amountType={occurrence.amountType}
            accountId={occurrence.accountId}
            accounts={accounts}
            status={item.status}
            entryId={occurrence.entryId}
            overridden={occurrence.overridden}
            candidates={(item.candidates ?? []).map((candidate) => ({
              id: candidate.id,
              dateLabel: day(candidate.date),
              amount: candidate.amount,
              description: candidate.description,
            }))}
          />
        )}
        {item.type === "invoice-due" && (
          <Link className={linkClass} href={`/app/cards/${item.refId}`}>
            {t("openCard")}
          </Link>
        )}
        {item.type === "goal-deadline" && (
          <Link className={linkClass} href="/app/planning/goals">
            {x("openGoals")}
          </Link>
        )}
      </div>
    </li>
  );
}
