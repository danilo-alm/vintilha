"use client";

import { useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Anchor, AnchorFigure } from "@/components/financial/anchor";
import { AccountsIcon, CardsIcon, InvestmentsIcon } from "@/components/icons";
import type { IconComponent } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { IconTile } from "@/components/ui/icon-tile";
import { Notice } from "@/components/ui/notice";
import { Panel } from "@/components/ui/panel";
import { SkeletonLine } from "@/components/ui/page-skeleton";
import { cn } from "@/lib/utils";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import {
  useReadingText,
  useReadingTime,
  useStateLine,
} from "../connection-texts";
import type {
  connectionDetail,
  ConnectionLink,
  Reading,
} from "../read-models/connections";
import { useBankContents } from "../use-bank-contents";
import { useFinanceRequest } from "./connection-requests";
import { CoverageTrail } from "./coverage-trail";

type Item = NonNullable<ReturnType<typeof connectionDetail>>;
/** How many readings answer "is it working?"; older ones add nothing. */
const shownReadings = 5;

/** One bank: up to when it told, what comes from it, the last readings and its tie to Pluggy. */
export function ConnectionDetail({
  item,
  readable,
  busy,
  onChangeId,
  onChanged,
}: {
  item: Item;
  /** There are keys that Pluggy accepts. */
  readable: boolean;
  busy: boolean;
  onChangeId: () => void;
  onChanged: () => Promise<unknown>;
}) {
  const t = useTranslations("Connections");
  const locale = useLocale();
  const line = useStateLine();
  const { day, time, moment, wholeDay } = useReadingTime();
  const { connection, state, coverage, since } = item;
  const { lastConsultedAt: last, nextSyncAt, lastResult } = connection;
  const [opened] = useState(() => Date.now());
  const stopped = state === "stopped";
  const reads =
    readable && !!connection.confirmedAt && connection.status === "authorised";
  const next =
    reads && nextSyncAt && Date.parse(nextSyncAt) > opened ? nextSyncAt : null;
  const names = lastResult?.failedNames;
  const readings = connection.readings.slice(0, shownReadings);
  return (
    <>
      {connection.awaitingResources && (
        <Notice>{t("awaitingResources")}</Notice>
      )}
      {!!lastResult?.failed && (
        <Notice tone="danger" role="alert">
          {names?.length
            ? t("failedNotice", {
                names: new Intl.ListFormat(locale).format(names),
              })
            : t("failedNoticeUnnamed")}
        </Notice>
      )}
      {connection.partial && !lastResult?.failed && (
        <Notice tone="warning">{t("partialNotice")}</Notice>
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
        <PluggyTie
          item={item}
          readable={readable}
          busy={busy}
          onChangeId={onChangeId}
          onChanged={onChanged}
          className="lg:col-start-1"
        />
      </div>
    </>
  );
}

const icons = {
  account: AccountsIcon,
  card: CardsIcon,
  investment: InvestmentsIcon,
};

function Contents({
  links,
  staleSince,
}: {
  links: readonly ConnectionLink[];
  /** The bank stopped telling: the values are from that day, and each one says so. */
  staleSince: string | null;
}) {
  const contents = useBankContents(links, staleSince);
  if (!contents)
    return links.map(({ localId }) => (
      <SkeletonLine key={localId} className="my-4 w-2/3" />
    ));
  return (
    <ul className="divide-y divide-divider">
      {contents.map(({ id, kind, href, name, note, value, currency }) => (
        <ContentRow
          key={id}
          href={href}
          icon={icons[kind]}
          name={name}
          note={note}
          value={
            <MoneyValue
              value={value}
              currency={currency}
              tone={kind === "card" ? undefined : "auto"}
            />
          }
        />
      ))}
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
  const text = useReadingText();
  const { moment } = useReadingTime();
  return (
    <ol>
      {readings.map((reading, index) => (
        <li
          key={`${reading.at}:${index}`}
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
              reading.failed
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
                reading.failed > 0 && "text-danger",
              )}
            >
              {text(reading, expired && index === 0)}
            </p>
            <p className="text-[13px] leading-[1.125rem] text-muted-foreground">
              {moment(reading.at)}
            </p>
            {reading.review > 0 && (
              <p className="text-[13px] leading-5">
                {t("leftOut", { count: reading.review })}
              </p>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Which identifier this is on Pluggy, and the two ways to change that. */
function PluggyTie({
  item: { connection, state },
  readable,
  busy,
  onChangeId,
  onChanged,
  className,
}: {
  item: Item;
  readable: boolean;
  busy: boolean;
  onChangeId: () => void;
  onChanged: () => Promise<unknown>;
  className?: string;
}) {
  const t = useTranslations("Connections");
  const request = useFinanceRequest();
  const over = state === "disconnected";
  return (
    <Panel title={t("pluggyTie")} className={className}>
      <p className="text-[15px] leading-6 text-muted-foreground">
        {over ? t("historyKept") : t("idEndsIn", { end: connection.itemHint })}
      </p>
      {!over && (
        <div className="action-row mt-3 flex flex-wrap gap-2">
          {readable && (
            <Button
              variant="outline"
              disabled={busy}
              aria-haspopup="dialog"
              onClick={onChangeId}
            >
              {t("changeId")}
            </Button>
          )}
          <ConfirmDialog
            title={t("disconnect")}
            description={t("disconnectNote")}
            triggerLabel={t("disconnect")}
            confirmLabel={t("disconnect")}
            variant="danger"
            triggerDisabled={busy}
            doneMessage={t("disconnected")}
            onConfirm={async () => {
              try {
                await request(
                  `/${encodeURIComponent(connection.id)}/revoke`,
                  "POST",
                );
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
