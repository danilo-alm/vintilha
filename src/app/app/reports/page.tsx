import { getFormatter, getTimeZone, getTranslations } from "next-intl/server";
import { FileText, Lock } from "lucide-react";
import { AgendaIcon } from "@/components/icons";
import { privatePage } from "@/entrypoints/application";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CollectionCard } from "@/components/ui/collection-card";
import { Disclosure } from "@/components/ui/disclosure";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDialog } from "@/components/ui/form-dialog";
import { IconTile } from "@/components/ui/icon-tile";
import { MultiSelect } from "@/components/ui/multi-select";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { Stat, StatGrid } from "@/components/ui/stat";
import Link from "next/link";
import { isApplicationFailure } from "@/modules/access/application/access";
import { addMonths } from "@/modules/cards/domain/card";
import { addDays } from "@/modules/planning/domain/calendar";
import {
  reportTypes,
  type ReportDocument,
  type ReportType,
} from "@/modules/reports/application/reports";
import {
  ClosingForm,
  ReopenClosing,
  SaveVersion,
  ScheduleForm,
  ScheduleToggle,
} from "@/modules/reports/components/report-actions";
import { ReportDocumentView } from "@/modules/reports/components/report-document";
import { ReportShortcuts } from "@/modules/reports/components/report-shortcuts";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { Field } from "@/components/ui/field";
import { DateField } from "@/components/ui/date-field";
import { reportTab } from "@/modules/reports/components/report-tab";
import { closingDrift } from "@/modules/reports/read-models/closings";
import {
  limitsAnswer,
  reportScreen,
} from "@/modules/reports/read-models/report-screen";

const asList = (value: string | string[] | undefined) =>
  value === undefined ? [] : typeof value === "string" ? [value] : value;

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { reports, accounts, planning, cookie } = await privatePage();
  const t = await getTranslations("ReportsUI");
  const r = await getTranslations("Reports");
  const flow = await getTranslations("LedgerFlow");
  const format = await getFormatter();
  const input = await searchParams;
  const tab = reportTab(input.tab);
  const typeOptions = reportTypes.map((value) => ({
    value,
    label: r(`type_${value}`),
  }));
  const day = (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), {
      dateStyle: "medium",
      timeZone: "UTC",
    });
  const monthName = (value: string) =>
    format.dateTime(new Date(`${value}-15T12:00:00Z`), {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: await getTimeZone(),
  }).format(new Date());
  const thisMonth = today.slice(0, 7);

  let body;
  if (tab === "build") {
    const list = (await accounts.list(cookie)).filter((item) => !item.archived);
    const type = reportTypes.includes(input.type as ReportType)
      ? (input.type as ReportType)
      : "summary";
    const from =
      typeof input.from === "string" ? input.from : `${thisMonth}-01`;
    const to = typeof input.to === "string" ? input.to : today;
    const accountIds = asList(input.accountIds);
    const request = {
      type,
      from,
      to,
      ...(accountIds.length ? { accountIds } : {}),
    };
    let document: ReportDocument | undefined;
    try {
      document = await reports.build(cookie, request);
    } catch (error) {
      if (
        !isApplicationFailure(error) ||
        !["invalid", "notFound"].includes(error.code)
      )
        throw error;
    }
    const screen = document && reportScreen(document);
    const answer =
      screen?.limits &&
      limitsAnswer(await planning.budgetsPage(cookie, screen.limits));
    const form = (
      <form
        method="get"
        aria-label={t("buildForm")}
        className="grid grid-cols-2 items-end gap-3 pt-1.5 [&>:nth-child(1)]:col-span-2 [&>:nth-child(4)]:col-span-2 lg:[&>*]:col-span-1! lg:grid-cols-[1.4fr_1fr_1fr_1.2fr_auto]"
      >
        <Field id="report-type" label={t("reportType")}>
          <Select
            key={type}
            name="type"
            defaultValue={type}
            options={typeOptions}
          />
        </Field>
        <Field id="report-from" label={flow("from")}>
          <DateField name="from" required defaultValue={from} />
        </Field>
        <Field id="report-to" label={flow("to")}>
          <DateField name="to" required defaultValue={to} />
        </Field>
        <Field id="report-accounts" label={r("accounts")}>
          <MultiSelect
            key={accountIds.join()}
            label={r("accounts")}
            name="accountIds"
            defaultValue={accountIds}
            options={list.map((item) => ({
              value: item.id,
              label: item.nickname,
            }))}
            placeholder={t("allAccounts")}
            allLabel={t("allAccounts")}
            unit={t("accountsUnit")}
          />
        </Field>
        <Button type="submit" className="justify-self-start">
          {t("show")}
        </Button>
      </form>
    );
    body = (
      <>
        {screen ? (
          <>
            <ReportDocumentView
              document={screen.document}
              folded
              headerActions={<SaveVersion input={request} />}
              controls={
                <Disclosure className="mt-1" summary={t("changeReport")}>
                  {form}
                </Disclosure>
              }
            />
            <ReportShortcuts
              limits={
                screen.limits && answer ? { ...screen.limits, answer } : null
              }
              cards={screen.cards}
            />
            <p className="mt-2 text-xs leading-4 text-muted-foreground">
              {t("saveHint")}
            </p>
          </>
        ) : (
          <>
            <Notice tone="danger" role="alert" className="mb-3">
              {t("invalidPeriod")}
            </Notice>
            <Card className="p-4">{form}</Card>
          </>
        )}
      </>
    );
  } else if (tab === "versions") {
    const versions = await reports.versions(cookie);
    body = versions.length ? (
      <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {versions.map((version) => (
          <li key={version.id} className="min-w-0">
            <CollectionCard
              id={`version-${version.id}`}
              href={`/app/reports/${version.id}`}
              title={r(`type_${version.type}`)}
              subtitle={r("versionNumber", { number: version.number })}
              mark={<IconTile icon={FileText} />}
              badges={
                <Badge tone={version.origin === "manual" ? "neutral" : "info"}>
                  {t(`origin_${version.origin}`)}
                </Badge>
              }
              primary={
                <p className="text-[13px] leading-5 font-medium">
                  {day(version.from)} – {day(version.to)}
                </p>
              }
              footer={`${r("generatedAt")}: ${format.dateTime(
                new Date(version.generatedAt),
                { dateStyle: "medium", timeStyle: "short" },
              )}`}
            />
          </li>
        ))}
      </ul>
    ) : (
      <EmptyState
        icon={FileText}
        title={t("versionsEmptyTitle")}
        description={t("versionsEmpty")}
        action={
          <Button asChild variant="outline">
            <Link href="/app/reports">{t("tab_build")}</Link>
          </Button>
        }
      />
    );
  } else if (tab === "closing") {
    const closings = await reports.closings(cookie);
    const closedMonths = new Set(
      closings.filter((item) => item.status === "closed").map((c) => c.month),
    );
    // Only months already over can close; the last year covers the usual routine.
    const candidates = Array.from({ length: 12 }, (_, index) =>
      addMonths(thisMonth, -(index + 1)),
    )
      .filter((month) => !closedMonths.has(month))
      .map((value) => ({ value, label: monthName(value) }));
    body = (
      <>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p className="max-w-2xl text-[13px] leading-5 text-muted-foreground">
            {t("closingIntro")}
          </p>
          <FormDialog
            title={t("closeMonth")}
            triggerLabel={t("closeMonth")}
            description={t("closingDialogNote")}
          >
            <ClosingForm months={candidates} />
          </FormDialog>
        </div>
        {closings.length ? (
          <ul className="grid gap-3 lg:grid-cols-2">
            {closings.map((closing) => {
              const open = closing.status === "closed";
              const difference = closingDrift(closing);
              return (
                <li key={closing.id} className="min-w-0">
                  <Card className="h-full p-3.5">
                    <div className="flex items-start gap-2.5">
                      <IconTile
                        icon={Lock}
                        tone={open ? "primary" : "neutral"}
                      />
                      <div className="min-w-0 flex-1">
                        <h2 className="flex flex-wrap items-center gap-x-1.5 text-sm leading-5 font-semibold first-letter:uppercase">
                          {monthName(closing.month)}
                          <Badge tone={open ? "success" : "neutral"}>
                            {t(`closing_${closing.status}`)}
                          </Badge>
                        </h2>
                        <p className="text-xs leading-4 text-muted-foreground">
                          {t("closedAt", {
                            date: format.dateTime(new Date(closing.closedAt), {
                              dateStyle: "medium",
                            }),
                          })}
                        </p>
                      </div>
                      {open && (
                        <ReopenClosing
                          id={closing.id}
                          month={monthName(closing.month)}
                        />
                      )}
                    </div>
                    <StatGrid className="mt-3 grid-cols-2 sm:grid-cols-3">
                      <Stat label={r("metric_income")}>
                        <MoneyValue value={closing.totals.income} />
                      </Stat>
                      <Stat label={r("metric_expense")}>
                        <MoneyValue value={closing.totals.expense} />
                      </Stat>
                      <Stat label={r("metric_result")}>
                        <MoneyValue value={closing.totals.result} tone="auto" />
                      </Stat>
                    </StatGrid>
                    {closing.note && (
                      <p className="mt-2 text-xs leading-4 text-muted-foreground [overflow-wrap:anywhere]">
                        {closing.note}
                      </p>
                    )}
                    {open && closing.changedSince && (
                      <Notice
                        tone="warning"
                        title={t("changedTitle")}
                        className="mt-3"
                      >
                        {t("changedNote")}{" "}
                        <span className="whitespace-nowrap">
                          {t("changedNow")}{" "}
                          <MoneyValue value={closing.currentResult} />
                        </span>
                        {" · "}
                        <span className="whitespace-nowrap">
                          {t("changedDifference")}{" "}
                          <MoneyValue value={difference} />
                        </span>
                      </Notice>
                    )}
                    <Link
                      href={`/app/reports/${closing.reportVersionId}`}
                      className="mt-1 inline-flex min-h-11 items-center text-xs font-medium text-primary hover:underline pointer-fine:min-h-6"
                    >
                      {t("openClosingReport")}
                    </Link>
                  </Card>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState
            icon={Lock}
            title={t("closingsEmptyTitle")}
            description={t("closingsEmpty")}
          />
        )}
      </>
    );
  } else {
    const schedules = await reports.schedules(cookie);
    body = (
      <>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p className="max-w-2xl text-[13px] leading-5 text-muted-foreground">
            {t("scheduleNote")}
          </p>
          <FormDialog title={t("schedule")} triggerLabel={t("schedule")}>
            <ScheduleForm
              types={typeOptions}
              defaultDate={`${addMonths(thisMonth, 1)}-01`}
              minDate={addDays(today, 1)}
            />
          </FormDialog>
        </div>
        {schedules.length ? (
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {schedules.map((schedule) => (
              <li key={schedule.id} className="min-w-0">
                <Card className="flex h-full items-start gap-2.5 p-3.5">
                  <IconTile
                    icon={AgendaIcon}
                    tone={schedule.active ? "primary" : "neutral"}
                  />
                  <div className="min-w-0 flex-1">
                    <h2 className="flex flex-wrap items-center gap-x-1.5 text-sm leading-5 font-semibold">
                      {r(`type_${schedule.type}`)}
                      <Badge tone={schedule.active ? "success" : "neutral"}>
                        {t(schedule.active ? "active" : "paused")}
                      </Badge>
                    </h2>
                    <p className="mt-0.5 text-xs leading-4 text-muted-foreground">
                      {t(`frequency_${schedule.frequency}`)}
                      {schedule.active &&
                        ` · ${t("nextOn", { date: day(schedule.nextRun) })}`}
                    </p>
                  </div>
                  <ScheduleToggle
                    id={schedule.id}
                    active={schedule.active}
                    name={r(`type_${schedule.type}`)}
                  />
                </Card>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={AgendaIcon}
            title={t("schedulesEmptyTitle")}
            description={t("schedulesEmpty")}
          />
        )}
      </>
    );
  }
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      {tab === "build" && <h2 className="sr-only">{t("tab_build")}</h2>}
      {body}
    </>
  );
}
