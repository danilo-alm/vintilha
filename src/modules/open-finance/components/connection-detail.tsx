"use client";

import { useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Anchor, AnchorFigure } from "@/components/financial/anchor";
import { AccountsIcon, CardsIcon, InvestmentsIcon } from "@/components/icons";
import type { IconComponent } from "@/components/icons";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Disclosure } from "@/components/ui/disclosure";
import { IconTile } from "@/components/ui/icon-tile";
import { Notice } from "@/components/ui/notice";
import { Panel } from "@/components/ui/panel";
import { SkeletonLine } from "@/components/ui/page-skeleton";
import { todayInBrazil } from "@/lib/brazil-date";
import {
  useAccounts,
  useBalances,
  useCardsCollection,
} from "@/lib/entity-selectors";
import { useDayMonth } from "@/lib/use-day-month";
import { cn } from "@/lib/utils";
import { BalanceLine } from "@/modules/balances/components/balance-line";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import type {
  connectionDetail,
  ConnectionLink,
  ConnectionsView,
  Reading,
} from "../read-models/connections";
import { useFinanceRequest } from "./connection-requests";
import { useReadingTime, useStateLine } from "./connection-words";
import { CoverageTrail } from "./coverage-trail";

type Item = NonNullable<ReturnType<typeof connectionDetail>>;
/** How many readings answer "is it working?"; older ones add nothing. */
const shownReadings = 5;

/** One bank: up to when it told, what comes from it, the last readings and the authorization. */
export function ConnectionDetail({
  item,
  linkage,
  mode,
  busy,
  onChanged,
}: {
  item: Item;
  linkage: ConnectionsView["linkage"];
  mode: ConnectionsView["mode"];
  busy: boolean;
  onChanged: () => Promise<unknown>;
}) {
  const t = useTranslations("Connections");
  const legal = useTranslations("OpenFinance");
  const locale = useLocale();
  const line = useStateLine();
  const { day, time, moment, wholeDay } = useReadingTime();
  const { connection, state, coverage, since } = item;
  const { lastConsultedAt: last, nextSyncAt, lastResult } = connection;
  const [opened] = useState(() => Date.now());
  const linked = linkage === "linked";
  const stopped = state === "stopped";
  const reads =
    !!connection.confirmedAt &&
    connection.status === "authorised" &&
    !connection.revokePending;
  const next =
    reads && nextSyncAt && Date.parse(nextSyncAt) > opened ? nextSyncAt : null;
  const names = lastResult?.failedNames;
  const readings = connection.readings.slice(0, shownReadings);
  return (
    <>
      {state === "authorise" && (
        <Notice>
          {legal(
            linked
              ? "linkedAction"
              : mode === "production"
                ? "pendingNoticeReal"
                : "pendingNotice",
          )}
        </Notice>
      )}
      {linked && connection.status === "expired" && (
        <Notice tone="warning">{legal("linkedAction")}</Notice>
      )}
      {connection.revokePending && (
        <Notice tone="warning">{legal("revocationPendingNotice")}</Notice>
      )}
      {connection.awaitingResources && (
        <Notice>{legal("awaitingResources")}</Notice>
      )}
      {!!lastResult?.failed && (
        <Notice tone="danger" role="alert">
          {names?.length
            ? legal("failedNotice", {
                names: new Intl.ListFormat(locale).format(names),
              })
            : legal("failedNoticeUnnamed")}
        </Notice>
      )}
      {connection.partial && !lastResult?.failed && (
        <Notice tone="warning">{legal("partialNotice")}</Notice>
      )}
      <Anchor>
        {coverage && last ? (
          <AnchorFigure
            label={t("dataUntil")}
            value={stopped ? wholeDay(last) : moment(last, true)}
            aside={
              stopped
                ? line(item)
                : next && t("nextReading", { time: time(next) })
            }
            help={t("readingHelp")}
          >
            <CoverageTrail
              coverage={coverage}
              problem={stopped}
              className="mt-4"
            />
            <p className="mt-1.5 flex justify-between gap-3 text-[13px] leading-5 text-muted-foreground">
              <span>
                {since && t("since", { day: day(`${since}T12:00:00Z`) })}
              </span>
              <span aria-hidden="true" className="font-semibold text-today">
                {t("now")}
              </span>
            </p>
          </AnchorFigure>
        ) : (
          <AnchorFigure
            label={t("situation")}
            value={state === "current" ? moment(last!) : t(`state_${state}`)}
            aside={line(item)}
          />
        )}
      </Anchor>
      {/* The readings stand beside the other two on a wide screen, and between them on a phone. */}
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:grid-rows-[auto_1fr]">
        {connection.links.length > 0 && (
          <Panel title={t("contents")}>
            <Contents
              links={connection.links}
              staleSince={stopped && last ? day(last) : null}
            />
          </Panel>
        )}
        {readings.length > 0 && (
          <Panel
            title={t("readings")}
            className="lg:col-start-2 lg:row-span-2 lg:row-start-1"
          >
            <Readings
              readings={readings}
              current={state === "current"}
              expired={connection.status === "expired"}
            />
          </Panel>
        )}
        <Authorization
          item={item}
          linkage={linkage}
          busy={busy}
          onChanged={onChanged}
          className="lg:col-start-1"
        />
      </div>
    </>
  );
}

function Contents({
  links,
  staleSince,
}: {
  links: readonly ConnectionLink[];
  /** The bank stopped telling: the values are from that day, and each one says so. */
  staleSince: string | null;
}) {
  const t = useTranslations("Connections");
  const today = todayInBrazil();
  const accounts = useAccounts().data;
  const balances = useBalances().data;
  const cards = useCardsCollection(today.slice(0, 7)).data;
  const kinds = useTranslations("PersistentAccounts");
  const extras = useTranslations("AccountsExtras");
  const day = useDayMonth();
  if (!accounts || !balances || !cards)
    return links.map(({ localId }) => (
      <SkeletonLine key={localId} className="my-4 w-2/3" />
    ));
  return (
    <ul className="divide-y divide-divider">
      {links.map(({ kind, localId, count }) => {
        if (kind === "card") {
          const card = cards.overview.find((item) => item.card.id === localId);
          if (!card) return null;
          const invoice = cards.due.invoices.find(
            (item) => item.cardId === localId,
          );
          return (
            <ContentRow
              key={localId}
              href={`/app/cards/${localId}`}
              icon={CardsIcon}
              name={card.card.nickname}
              note={
                invoice
                  ? t("invoiceDue", { day: day(invoice.due) })
                  : staleSince
                    ? t("balanceOf", { day: staleSince })
                    : t("nothingDue")
              }
              value={<MoneyValue value={invoice?.amount ?? "0.00"} />}
            />
          );
        }
        const account = accounts.find((item) => item.id === localId);
        if (!account) return null;
        return (
          <ContentRow
            key={localId}
            href={`/app/accounts/${localId}`}
            icon={kind === "investment" ? InvestmentsIcon : AccountsIcon}
            name={account.nickname}
            note={
              staleSince
                ? t("balanceOf", { day: staleSince })
                : kind === "investment"
                  ? t("count_investment", { count })
                  : account.maskedIdentifier
                    ? extras("identifierShort", {
                        value: account.maskedIdentifier,
                      })
                    : kinds(account.type)
            }
            value={
              <BalanceLine
                summary={balances.find((item) => item.accountId === localId)}
              />
            }
          />
        );
      })}
    </ul>
  );
}

function ContentRow({
  href,
  icon,
  name,
  note,
  value,
}: {
  href: string;
  icon: IconComponent;
  name: string;
  note: string;
  value: React.ReactNode;
}) {
  return (
    <li className="relative flex min-h-15 flex-wrap items-center gap-x-3 gap-y-1 py-2.5 transition-colors hover:bg-subtle/60 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-ring">
      <IconTile icon={icon} />
      <div className="min-w-0 flex-[1_1_7rem]">
        <h3 className="text-[15px] leading-5 font-medium [overflow-wrap:anywhere]">
          <Link
            href={href}
            className="after:absolute after:inset-0 focus-visible:outline-none"
          >
            {name}
          </Link>
        </h3>
        <p className="text-[13px] leading-[1.125rem] text-muted-foreground first-letter:uppercase">
          {note}
        </p>
      </div>
      <p className="ms-auto text-end text-base leading-5 font-semibold">
        {value}
      </p>
    </li>
  );
}

function Readings({
  readings,
  current,
  expired,
}: {
  readings: readonly Reading[];
  current: boolean;
  /** The authorization ended, which is why the last reading failed. */
  expired: boolean;
}) {
  const t = useTranslations("Connections");
  const locale = useLocale();
  const { moment } = useReadingTime();
  return (
    <ol>
      {readings.map(({ at, entries, review, failed, failedNames }, index) => (
        <li
          key={`${at}:${index}`}
          className="relative flex gap-3 pb-3 last:pb-0"
        >
          {index < readings.length - 1 && (
            <span
              aria-hidden="true"
              className="absolute start-[5px] top-3 -bottom-1 w-0.5 bg-trail"
            />
          )}
          <span
            aria-hidden="true"
            className={cn(
              "relative mt-1 size-3 shrink-0 rounded-full forced-color-adjust-none",
              failed
                ? "border-[3px] border-danger bg-card"
                : index === 0 && current
                  ? "bg-today"
                  : "bg-trail",
            )}
          />
          <div className="min-w-0">
            <p
              className={cn(
                "text-[15px] leading-5 [overflow-wrap:anywhere]",
                failed > 0 && "text-danger",
              )}
            >
              {!failed
                ? t("newEntries", { count: entries })
                : failedNames?.length
                  ? t("missingNames", {
                      names: new Intl.ListFormat(locale).format(failedNames),
                    })
                  : t(expired && index === 0 ? "askedToConfirm" : "unread")}
            </p>
            <p className="text-[13px] leading-[1.125rem] text-muted-foreground">
              {moment(at)}
            </p>
            {review > 0 && (
              <p className="text-[13px] leading-5">
                {t("leftOut", { count: review })}
              </p>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}

function Authorization({
  item: { connection, state },
  linkage,
  busy,
  onChanged,
  className,
}: {
  item: Item;
  linkage: ConnectionsView["linkage"];
  busy: boolean;
  onChanged: () => Promise<unknown>;
  className?: string;
}) {
  const t = useTranslations("Connections");
  const legal = useTranslations("OpenFinance");
  const request = useFinanceRequest();
  const linked = linkage === "linked";
  const over = state === "disconnected";
  return (
    <Panel title={t("authorization")} className={className}>
      <p className="text-[15px] leading-6 text-muted-foreground">
        {t(over ? "historyKept" : linked ? "readOnlyLinked" : "readOnly")}
      </p>
      {!linked && (
        <Disclosure summary={t("learnMore")} className="mt-1">
          <div className="max-w-prose space-y-2 text-[13px] leading-5 text-muted-foreground">
            <p>{connection.products.map((item) => legal(item)).join(", ")}.</p>
            <p>{legal("duration")}</p>
            <p>{legal("purpose")}</p>
          </div>
        </Disclosure>
      )}
      {!over && (
        <div className="mt-3">
          <ConfirmDialog
            title={t("disconnect")}
            description={legal(linked ? "linkedRevokeNotice" : "revokeNotice")}
            triggerLabel={t("disconnect")}
            confirmLabel={t("disconnect")}
            variant="danger"
            triggerDisabled={busy}
            doneMessage={t("disconnected")}
            onConfirm={async () => {
              try {
                await request(`/${encodeURIComponent(connection.id)}/revoke`);
              } catch {
                await onChanged();
                return { error: t("requestError") };
              }
              await onChanged();
            }}
          />
        </div>
      )}
    </Panel>
  );
}
