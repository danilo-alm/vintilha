"use client";

import { useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { RefreshCw } from "lucide-react";
import { Anchor, AnchorFigure } from "@/components/financial/anchor";
import { StateDot } from "@/components/financial/state-dot";
import { ConnectionsIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CollectionCard } from "@/components/ui/collection-card";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDialog } from "@/components/ui/form-dialog";
import { LoadFailure } from "@/components/ui/load-failure";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { todayInBrazil } from "@/lib/brazil-date";
import { notify } from "@/lib/notify";
import { useMonthName } from "@/lib/use-day-month";
import { cn } from "@/lib/utils";
import {
  connectionDetail,
  connectionsPage,
  type Calendar,
  type ConnectionItem,
  type ConnectionsView,
} from "../read-models/connections";
import { ConnectFlow } from "./connect-flow";
import { ConnectionDetail } from "./connection-detail";
import {
  isConflict,
  useConnections,
  useFinanceRequest,
} from "./connection-requests";
import {
  bankName,
  BankMark,
  dayInBrazil,
  StateBadge,
  useContents,
  useReadingTime,
  useStateLine,
} from "./connection-words";
import { ConnectionsSkeleton } from "./connections-skeleton";
import { CoverageTrail } from "./coverage-trail";

/** Same tab: the bank link is single use and expires in about a minute, so nothing may block it. */
const openBank = (url: string) => window.location.assign(url);
const linkTo = (id: string) =>
  `/app/connections?consent=${encodeURIComponent(id)}`;

export function ConnectionsPageClient({
  selectedId,
  navigate = openBank,
}: {
  selectedId?: string;
  navigate?: (url: string) => void;
}) {
  const t = useTranslations("Connections");
  const legal = useTranslations("OpenFinance");
  const { view, failed, reload, retry } = useConnections();
  const request = useFinanceRequest();
  const [updating, setUpdating] = useState<string | null>(null);
  const [error, setError] = useState("");
  const back = { href: "/app/connections", label: t("title") };

  if (failed)
    return (
      <>
        <PageHeader title={t("title")} />
        <LoadFailure title={t("loadError")} onRetry={retry} />
      </>
    );
  if (!view) return <ConnectionsSkeleton detail={!!selectedId} />;
  if (!view.configured)
    return (
      <>
        <PageHeader title={t("title")} />
        <EmptyState
          icon={ConnectionsIcon}
          title={legal("notConfiguredTitle")}
          description={legal("notConfigured")}
          action={
            <>
              <Button asChild>
                <Link href="/app/imports/new">{t("importInstead")}</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/app/accounts">{legal("backToAccounts")}</Link>
              </Button>
            </>
          }
        />
      </>
    );

  async function update({ connection }: ConnectionItem) {
    if (updating !== null) return;
    setUpdating(connection.id);
    setError("");
    try {
      await request(`/${encodeURIComponent(connection.id)}/sync`);
      const next = await reload();
      const [latest] =
        next?.connections.find(({ id }) => id === connection.id)?.readings ??
        [];
      // What did not come is written on the page, by name, instead of a success here.
      if (latest && !latest.failed)
        notify(t("updated", { count: latest.entries }));
    } catch (failure) {
      setError(
        t(
          !isConflict(failure)
            ? "requestError"
            : view?.linkage === "linked"
              ? "linkedStopped"
              : "askedAgain",
        ),
      );
      await reload();
    } finally {
      setUpdating(null);
    }
  }
  /** The one thing to do next with a bank, on its card and on its page. */
  const actionOf = (item: ConnectionItem) => {
    const { connection, state, step } = item;
    if (!step) return null;
    if (step === "update") {
      const busy = updating === connection.id;
      return (
        <Button
          disabled={updating !== null}
          aria-busy={busy}
          onClick={() => void update(item)}
        >
          <RefreshCw
            aria-hidden="true"
            className={cn(busy && "animate-spin motion-reduce:animate-none")}
          />
          {t(state === "stopped" ? "checkAgain" : "updateNow")}
        </Button>
      );
    }
    return (
      <FormDialog
        title={t("connect")}
        triggerLabel={t(
          step === "resume"
            ? state === "authorise"
              ? "continue"
              : "bringAll"
            : state === "refused"
              ? "tryAgain"
              : state === "disconnected"
                ? "connectAgain"
                : "reconnect",
        )}
        triggerIcon="none"
      >
        <ConnectFlow
          view={view}
          connection={connection}
          start={step === "resume" ? "read" : "authorise"}
          onChanged={reload}
          navigate={navigate}
        />
      </FormDialog>
    );
  };
  const notices = (
    <>
      {view.mode === "sandbox" && (
        <Notice role="note">{legal("sandbox")}</Notice>
      )}
      {error && (
        <Notice tone="danger" role="alert">
          {error}
        </Notice>
      )}
    </>
  );

  const calendar: Calendar = { today: todayInBrazil(), dayOf: dayInBrazil };
  if (selectedId) {
    const item = connectionDetail(view, selectedId, calendar);
    if (!item)
      return (
        <>
          <PageHeader back={back} title={t("notFound")} />
          <Notice tone="warning" role="alert">
            {t("notFoundNote")}
          </Notice>
        </>
      );
    return (
      <>
        <PageHeader
          back={back}
          mark={<BankMark catalogId={item.connection.catalogId} />}
          title={bankName({
            catalogId: item.connection.catalogId,
            name: item.connection.institutionName,
          })}
          actions={actionOf(item)}
        />
        <div className="grid gap-3">
          {notices}
          <ConnectionDetail
            item={item}
            linkage={view.linkage}
            mode={view.mode}
            busy={updating !== null}
            onChanged={reload}
          />
        </div>
      </>
    );
  }

  const connect = (
    <FormDialog
      title={t("connect")}
      triggerLabel={t("connect")}
      triggerIcon={view.connections.length ? "plus" : "none"}
    >
      <ConnectFlow
        view={view}
        start="bank"
        onChanged={reload}
        navigate={navigate}
      />
    </FormDialog>
  );
  if (!view.connections.length)
    return (
      <>
        <PageHeader title={t("title")} />
        <div className="grid gap-3">
          {notices}
          <FirstBank connect={connect} />
        </div>
      </>
    );
  return (
    <>
      <PageHeader title={t("title")} actions={connect} />
      <div className="grid gap-3">
        {notices}
        <BankList view={view} calendar={calendar} actionOf={actionOf} />
      </div>
    </>
  );
}

/** Nothing is connected yet: today is here, and what will come is still dots. */
function FirstBank({ connect }: { connect: React.ReactNode }) {
  const t = useTranslations("Connections");
  return (
    <Card className="grid max-w-2xl gap-1.5 p-6">
      <span aria-hidden="true" className="mb-4 flex items-center gap-1">
        <StateDot state="today" size={12} />
        <span className="trail-dotted h-0.5 flex-1" />
        <StateDot state="plan" size={12} />
      </span>
      <h2 className="text-xl leading-7 font-semibold">{t("firstTitle")}</h2>
      <p className="text-[15px] leading-[1.35rem] text-muted-foreground">
        {t("firstNote")}
      </p>
      <div className="action-row mt-3 flex flex-wrap gap-2">
        {connect}
        <Button asChild variant="outline">
          <Link href="/app/imports/new">{t("importInstead")}</Link>
        </Button>
      </div>
    </Card>
  );
}

function BankList({
  view,
  calendar,
  actionOf,
}: {
  view: ConnectionsView;
  calendar: Calendar;
  actionOf: (item: ConnectionItem) => React.ReactNode;
}) {
  const t = useTranslations("Connections");
  const monthName = useMonthName();
  const contents = useContents();
  const line = useStateLine();
  const { day, moment } = useReadingTime();
  const { items, lines, current, late, months } = connectionsPage(
    view,
    calendar,
  );
  const nameOf = ({ connection }: ConnectionItem) =>
    bankName({
      catalogId: connection.catalogId,
      name: connection.institutionName,
    });
  return (
    <>
      {lines.length > 0 && (
        <Anchor>
          <AnchorFigure
            label={t("upToDate")}
            value={t("upToDateCount", { current, total: lines.length })}
            aside={
              late && t("late", { bank: nameOf(late), count: late.behind ?? 0 })
            }
            help={t("readingHelp")}
          >
            <ul className="mt-3 grid gap-1 sm:mt-4 sm:gap-0">
              {lines.map((item) => {
                const { connection, coverage, state, since } = item;
                const stopped = state === "stopped";
                const last = connection.lastConsultedAt!;
                return (
                  <li
                    key={connection.id}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 sm:min-h-11 sm:grid-cols-[10rem_minmax(0,1fr)_8.5rem] lg:grid-cols-[13rem_minmax(0,1fr)_8.5rem] sm:gap-x-4"
                  >
                    <span className="flex min-w-0 items-center gap-2 text-[15px] leading-7 font-medium">
                      <BankMark size="xs" catalogId={connection.catalogId} />
                      <span className="truncate" title={nameOf(item)}>
                        {nameOf(item)}
                      </span>
                    </span>
                    <CoverageTrail
                      coverage={coverage}
                      problem={stopped}
                      className="max-sm:order-last max-sm:col-span-2"
                    />
                    <span
                      className={cn(
                        "text-end text-[13px] leading-5 whitespace-nowrap",
                        stopped ? "text-danger" : "text-muted-foreground",
                      )}
                    >
                      {since && (
                        <span className="sr-only">
                          {t("since", { day: day(`${since}T12:00:00Z`) })}{" "}
                        </span>
                      )}
                      {stopped
                        ? t("stoppedOn", { day: day(last) })
                        : moment(last)}
                    </span>
                  </li>
                );
              })}
            </ul>
            <div
              aria-hidden="true"
              className="mt-1 grid text-[13px] leading-5 text-muted-foreground sm:grid-cols-[10rem_minmax(0,1fr)_8.5rem] lg:grid-cols-[13rem_minmax(0,1fr)_8.5rem] sm:gap-x-4"
            >
              <span className="relative mx-1.5 h-5 sm:col-start-2">
                {months.map(({ month, at }, index) => (
                  <span
                    key={month}
                    className={cn(
                      "absolute -translate-x-1/2",
                      index % 2 === 1 && "max-sm:hidden",
                    )}
                    style={{ insetInlineStart: `${at}%` }}
                  >
                    {monthName(month, "short")}
                  </span>
                ))}
                <span className="absolute -end-1.5 font-semibold text-today">
                  {t("now")}
                </span>
              </span>
            </div>
          </AnchorFigure>
        </Anchor>
      )}
      <ul className="grid gap-3 md:grid-cols-2">
        {items.map((item) => {
          const { connection, state } = item;
          return (
            <li key={connection.id} className="min-w-0">
              <CollectionCard
                id={`connection-${connection.id}`}
                href={linkTo(connection.id)}
                title={nameOf(item)}
                mark={<BankMark catalogId={connection.catalogId} />}
                subtitle={
                  contents(item.counts) ||
                  t(state === "import" ? "authorisedAt" : "askedAt", {
                    moment: moment(connection.acceptedAt, true),
                  })
                }
                badges={
                  state === "current" ? undefined : <StateBadge state={state} />
                }
                primary={
                  <p className="text-[15px] leading-5 [overflow-wrap:anywhere]">
                    {line(item)}
                  </p>
                }
                level
                action={item.urgent ? actionOf(item) : undefined}
              />
            </li>
          );
        })}
      </ul>
    </>
  );
}
