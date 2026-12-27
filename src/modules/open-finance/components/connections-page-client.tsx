"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Plus, RefreshCw } from "lucide-react";
import { Anchor, AnchorFigure } from "@/components/financial/anchor";
import { Button } from "@/components/ui/button";
import { CollectionCard } from "@/components/ui/collection-card";
import { FormDialog } from "@/components/ui/form-dialog";
import { LoadFailure } from "@/components/ui/load-failure";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { todayInBrazil } from "@/lib/brazil-date";
import { notify } from "@/lib/notify";
import { useMonthName } from "@/lib/use-day-month";
import { cn } from "@/lib/utils";
import {
  bankName,
  dayInBrazil,
  stepText,
  useContents,
  useKeysAlarm,
  useReadingTime,
  useStateLine,
} from "../connection-texts";
import { useConnections } from "../finance-request";
import {
  asksPerson,
  canRead,
  connectionDetail,
  connectionsPage,
  type Calendar,
  type ConnectionItem,
  type ConnectionsView,
  type ConnectionView,
} from "../read-models/connections";
import { useBankUpdate } from "../use-bank-update";
import type { ChosenBank } from "../use-connect-flow";
import { ConnectFlow } from "./connect-flow";
import { ConnectionDetail } from "./connection-detail";
import { useFinanceRequest } from "./connection-requests";
import { BankMark, StateBadge } from "./connection-words";
import { ConnectionsSkeleton } from "./connections-skeleton";
import { CoverageTrail } from "./coverage-trail";
import { KeysDialog, type KeysStep } from "./keys-dialog";
import { PluggyLink } from "./pluggy-link";
import { Setup } from "./setup";

const linkTo = (id: string) =>
  `/app/connections?consent=${encodeURIComponent(id)}`;

/** What is open over the page. It outlives the button that opened it, which may leave the page. */
type Opened =
  | { type: "keys"; start: KeysStep }
  | {
      type: "bank";
      start: "bank" | "id" | "read";
      bank?: ChosenBank;
      connection?: ConnectionView;
    };

export function ConnectionsPageClient({ selectedId }: { selectedId?: string }) {
  const t = useTranslations("Connections");
  const request = useFinanceRequest();
  const { view, failed, reload, retry } = useConnections(request);
  const { updating, error, update } = useBankUpdate(request, reload, (count) =>
    notify(t("updated", { count })),
  );
  const [opened, setOpened] = useState<{ what: Opened; round: number } | null>(
    null,
  );
  const [open, setOpen] = useState(false);

  if (failed)
    return (
      <>
        <PageHeader title={t("title")} />
        <LoadFailure title={t("loadError")} onRetry={retry} />
      </>
    );
  if (!view) return <ConnectionsSkeleton detail={!!selectedId} />;

  const show = (what: Opened) => {
    setOpened({ what, round: (opened?.round ?? 0) + 1 });
    setOpen(true);
  };
  /** The one thing to do next with a bank, on its card and on its page. */
  const actionOf = (item: ConnectionItem) => {
    const { connection, step } = item;
    if (!step) return null;
    if (step === "update") {
      const busy = updating === connection.id;
      return (
        <Button
          disabled={updating !== null}
          aria-busy={busy}
          onClick={() => void update(connection.id)}
        >
          <RefreshCw
            aria-hidden="true"
            className={cn(busy && "animate-spin motion-reduce:animate-none")}
          />
          {t(stepText(item, busy))}
        </Button>
      );
    }
    return (
      <Button
        aria-haspopup="dialog"
        onClick={() =>
          show({
            type: "bank",
            connection,
            start: step === "resume" ? "read" : "id",
          })
        }
      >
        {t(stepText(item))}
      </Button>
    );
  };
  const notices = (
    <>
      {view.testOnly && <Notice role="note">{t("testOnly")}</Notice>}
      {view.connections.length > 0 && !canRead(view) && (
        <KeysAlarm
          keys={view.keys}
          onChange={() => show({ type: "keys", start: "change" })}
        />
      )}
      {error && (
        <Notice tone="danger" role="alert">
          {error}
        </Notice>
      )}
    </>
  );
  const calendar: Calendar = { today: todayInBrazil(), dayOf: dayInBrazil };
  return (
    <>
      {selectedId ? detail(selectedId) : list()}
      <FormDialog
        title={t(
          opened?.what.type === "keys"
            ? "keys"
            : opened?.what.type === "bank" && opened.what.connection
              ? "pluggyTie"
              : "add",
        )}
        open={open}
        onOpenChange={setOpen}
      >
        {opened?.what.type === "keys" ? (
          <KeysDialog
            key={opened.round}
            view={view}
            start={opened.what.start}
            onChanged={reload}
          />
        ) : (
          opened?.what.type === "bank" && (
            <ConnectFlow
              key={opened.round}
              view={view}
              connection={opened.what.connection}
              bank={opened.what.bank}
              start={opened.what.start}
              onChanged={reload}
            />
          )
        )}
      </FormDialog>
    </>
  );

  function detail(id: string) {
    const back = { href: "/app/connections", label: t("title") };
    const item = connectionDetail(view!, id, calendar);
    if (!item)
      return (
        <>
          <PageHeader back={back} title={t("notFound")} />
          <Notice tone="warning" role="alert">
            {t("notFoundNote")}
          </Notice>
        </>
      );
    const { connection } = item;
    return (
      <>
        <PageHeader
          back={back}
          mark={<BankMark catalogId={connection.catalogId} />}
          title={bankName({
            catalogId: connection.catalogId,
            name: connection.institutionName,
          })}
          actions={actionOf(item)}
        />
        <div className="grid gap-3">
          {notices}
          {canRead(view!) && asksPerson(connection) && (
            <Alarm
              title={t("askedToConfirm")}
              note={t("confirmAtPluggy")}
              action={<PluggyLink />}
            />
          )}
          <ConnectionDetail
            item={item}
            readable={canRead(view!)}
            busy={updating !== null}
            onChangeId={() => show({ type: "bank", connection, start: "id" })}
            onChanged={reload}
          />
        </div>
      </>
    );
  }

  function list() {
    if (!view!.connections.length)
      return (
        <>
          <PageHeader title={t("title")} />
          <div className="grid gap-3">
            {notices}
            <Setup
              view={view!}
              onKeys={() => show({ type: "keys", start: "view" })}
              onKeysSaved={reload}
              onAdd={(bank) =>
                show({ type: "bank", bank, start: bank ? "id" : "bank" })
              }
            />
          </div>
        </>
      );
    return (
      <>
        <PageHeader
          title={t("title")}
          actions={
            view!.keys && (
              <>
                <Button
                  variant="outline"
                  aria-haspopup="dialog"
                  onClick={() => show({ type: "keys", start: "view" })}
                >
                  {t("keys")}
                </Button>
                {canRead(view!) && (
                  <Button
                    aria-haspopup="dialog"
                    onClick={() => show({ type: "bank", start: "bank" })}
                  >
                    <Plus aria-hidden="true" />
                    {t("add")}
                  </Button>
                )}
              </>
            )
          }
        />
        <div className="grid gap-3">
          {notices}
          <BankList view={view!} calendar={calendar} actionOf={actionOf} />
        </div>
      </>
    );
  }
}

/** Nothing is read until the person acts: what happened, and the way out beside it. */
function Alarm({
  title,
  note,
  action,
}: {
  title: string;
  note: string;
  action: ReactNode;
}) {
  return (
    <div
      role="alert"
      className="motion-fade flex flex-wrap items-center gap-x-4 gap-y-2.5 rounded-xl bg-danger-soft px-4 py-3.5 max-sm:[&>[data-slot=button]]:grow"
    >
      <div className="min-w-0 flex-[999_1_15rem] text-[15px] leading-[1.35rem]">
        <p className="font-semibold text-danger">{title}</p>
        <p>{note}</p>
      </div>
      {action}
    </div>
  );
}

function KeysAlarm({
  keys,
  onChange,
}: {
  keys: ConnectionsView["keys"];
  onChange: () => void;
}) {
  const { title, note, action } = useKeysAlarm()(keys);
  return (
    <Alarm
      title={title}
      note={note}
      action={
        <Button aria-haspopup="dialog" onClick={onChange}>
          {action}
        </Button>
      }
    />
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
              !canRead(view)
                ? t("nothingRead")
                : late &&
                  t("late", { bank: nameOf(late), count: late.behind ?? 0 })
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
                  t("addedAt", {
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
