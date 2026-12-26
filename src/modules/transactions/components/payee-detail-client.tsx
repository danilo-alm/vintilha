"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ChevronRight, Undo2 } from "lucide-react";
import { ExpenseIcon, IncomeIcon } from "@/components/icons";
import { Anchor, AnchorFigure } from "@/components/financial/anchor";
import { InstitutionMark } from "@/components/financial/institution-identity";
import { ShareBar } from "@/components/financial/share-bar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconTile } from "@/components/ui/icon-tile";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Panel, Section } from "@/components/ui/panel";
import { chartMonth } from "@/lib/chart-month";
import { usePayeeDetail } from "@/lib/entity-selectors";
import { useRecordDay } from "@/lib/use-day-month";
import { useGradualList } from "@/lib/use-gradual-list";
import { cn } from "@/lib/utils";
import { accountIcon } from "@/modules/accounts/components/account-type-icon";
import { findInstitution } from "@/modules/institutions/catalog";
import { payeesHref } from "../presentation/payee-href";
import { payeeLayout } from "../presentation/payee-layout";
import type { PayeeDetail, PayeeRecord } from "../read-models/payees";
import { LabelIcon } from "./label-icon";
import { MoneyValue } from "./money-value";
import { PayeeDetailSkeleton } from "./payee-detail-skeleton";

type Context = NonNullable<ReturnType<typeof usePayeeDetail>["data"]>;

export function PayeeDetailClient() {
  const name = useSearchParams().get("name") ?? "";
  const t = useTranslations("Payees");
  const flow = useTranslations("LedgerFlow");
  const { data, error, retry } = usePayeeDetail(name);
  const back = { href: payeesHref, label: t("back") };
  if (error)
    return (
      <>
        <PageHeader back={back} title={name || t("title")} />
        <Notice tone="danger" role="alert">
          {t("loadError")}{" "}
          <button
            type="button"
            className="font-medium underline underline-offset-2"
            onClick={retry}
          >
            {flow("retry")}
          </button>
        </Notice>
      </>
    );
  if (!data) return <PayeeDetailSkeleton />;
  const { payee } = data;
  if (!payee)
    return (
      <>
        <PageHeader back={back} title={t("notFoundTitle")} />
        <Notice tone="warning">{t("notFound")}</Notice>
        <Button asChild className="mt-3">
          <Link href="/app/transactions/payees">{t("seePayees")}</Link>
        </Button>
      </>
    );
  const { pending, isolated, unconverted } = payee.left;
  const leftOut = [
    pending > 0 && t("leftPending", { count: pending }),
    isolated > 0 && t("leftIsolated", { count: isolated }),
    unconverted > 0 && t("leftUnconverted", { count: unconverted }),
  ].filter(Boolean);
  return (
    <>
      <PageHeader back={back} title={payee.name} />
      <div className={payeeLayout}>
        <div className="min-w-0 space-y-3">
          <Anchor bodyClassName="space-y-4">
            {payee.figures.map((figure, index) => (
              <AnchorFigure
                key={figure}
                label={t(figure)}
                help={
                  index === 0
                    ? t("totalsHelp")
                    : figure === "reimbursed"
                      ? t("reimbursedHelp")
                      : undefined
                }
                value={<MoneyValue value={payee[figure]} />}
              />
            ))}
          </Anchor>
          {leftOut.length > 0 && (
            <Notice role="note">
              {t("leftOut")} {leftOut.join(" · ")}
            </Notice>
          )}
          {payee.months.length > 0 && <Months payee={payee} />}
        </div>
        <Section className="mt-0" title={t("records")}>
          <Records key={name} name={name} records={payee.records} {...data} />
        </Section>
      </div>
    </>
  );
}

/** One bar per month and direction, all on the scale of the largest. */
function Months({ payee }: { payee: PayeeDetail }) {
  const t = useTranslations("Payees");
  const locale = useLocale();
  // With money going one way only, the name of the block above already says which.
  const both =
    payee.figures.some((figure) => figure === "spent") &&
    payee.figures.some((figure) => figure === "received");
  return (
    <Panel title={t("byMonth")}>
      <ul className="space-y-3">
        {payee.months.flatMap((month) =>
          month.figures.map((figure) =>
            figure === "reimbursed" ? null : (
              <li key={`${month.month}:${figure}`}>
                <p className="flex items-baseline justify-between gap-3 text-[13px] leading-5">
                  <span className="min-w-0 text-muted-foreground">
                    {chartMonth(locale, month.month)}
                    <span className={both ? undefined : "sr-only"}>
                      {" · "}
                      {t(figure)}
                    </span>
                  </span>
                  <span className="shrink-0 font-semibold">
                    <MoneyValue value={month[figure]} />
                  </span>
                </p>
                <ShareBar
                  size="sm"
                  className="mt-1"
                  parts={[
                    {
                      key: figure,
                      share:
                        figure === "spent"
                          ? month.spentShare
                          : month.receivedShare,
                      fill: figure === "spent" ? "expense" : "income",
                    },
                  ]}
                />
              </li>
            ),
          ),
        )}
      </ul>
    </Panel>
  );
}

function Records({
  name,
  records,
  accounts,
  cards,
  labels,
}: { name: string; records: PayeeRecord[] } & Omit<Context, "payee">) {
  const t = useTranslations("Payees");
  const flow = useTranslations("LedgerFlow");
  const x = useTranslations("LedgerExtras");
  const recordDay = useRecordDay();
  const { shown, left, show, setButton } = useGradualList(
    records,
    `payee|${name}`,
  );
  return (
    <>
      <Card className="overflow-hidden">
        <ul className="rows [--row-inset:0.75rem] sm:[--row-inset:1rem]">
          {shown.map((record) => {
            const id = `payee-${record.source}-${record.id}`;
            const charge = record.source === "charge";
            const account = accounts.find(
              (item) => !charge && item.id === record.placeId,
            );
            const place =
              account ??
              cards.find((item) => charge && item.id === record.placeId);
            const institution = findInstitution(place?.institutionId ?? null);
            const category = labels.find(
              (label) => label.id === record.categoryId,
            );
            return (
              <li
                key={id}
                className="group relative flex min-w-0 items-start gap-x-2 px-3 py-2.5 transition-colors hover:bg-subtle/60 sm:gap-x-3 sm:px-4"
              >
                {record.kind === "income" ? (
                  <IconTile icon={IncomeIcon} tone="success" />
                ) : record.kind === "reimbursement" ? (
                  <IconTile icon={Undo2} />
                ) : category ? (
                  <span
                    aria-hidden="true"
                    className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-subtle text-muted-foreground"
                  >
                    <LabelIcon icon={category.icon} />
                  </span>
                ) : (
                  <IconTile icon={ExpenseIcon} />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 items-start gap-x-3">
                    <div className="flex min-w-0 flex-1 items-center gap-x-2">
                      <Link
                        href={
                          charge
                            ? `/app/cards/${record.placeId}/charges/${record.id}`
                            : `/app/transactions/${record.id}`
                        }
                        aria-label={record.description}
                        aria-describedby={`${id}-value ${id}-meta ${id}-when`}
                        className="min-w-0 after:absolute after:inset-0 after:ring-primary after:ring-inset focus-visible:outline-none focus-visible:after:ring-2"
                      >
                        <span
                          title={record.description}
                          className="block truncate text-[13px] leading-5 font-medium transition-colors group-hover:text-primary"
                        >
                          {record.description}
                        </span>
                      </Link>
                      {record.pending && (
                        <Badge tone="warning">{flow("pending")}</Badge>
                      )}
                    </div>
                    <p
                      id={`${id}-value`}
                      className={cn(
                        "shrink-0 text-end text-[13px] leading-5 font-semibold",
                        record.kind === "income" && "text-success",
                      )}
                    >
                      <MoneyValue
                        value={record.amount}
                        currency={record.currency}
                      />
                    </p>
                  </div>
                  <div className="flex min-w-0 items-start gap-x-3 text-xs leading-5 text-muted-foreground">
                    <div
                      id={`${id}-meta`}
                      className="flex min-w-0 flex-1 items-center gap-x-2.5 max-sm:flex-wrap"
                    >
                      {record.pending && (
                        <span className="sr-only">{flow("pending")}</span>
                      )}
                      {place && (
                        <span className="flex max-w-full min-w-0 items-center gap-1">
                          <InstitutionMark
                            size="xs"
                            accent={institution?.accent}
                            secondaryAccent={institution?.secondaryAccent}
                            logo={institution?.logo}
                            icon={account && accountIcon(account)}
                          />
                          <span className="truncate" title={place.nickname}>
                            {place.nickname}
                          </span>
                        </span>
                      )}
                      {record.isolated ? (
                        <span className="shrink-0">{t("installment")}</span>
                      ) : (
                        category && (
                          <span
                            className="max-w-full min-w-0 truncate"
                            title={category.name}
                          >
                            {category.name}
                          </span>
                        )
                      )}
                    </div>
                    <p
                      id={`${id}-when`}
                      className="shrink-0 text-end whitespace-nowrap"
                    >
                      {record.value === null ? (
                        <span className="font-medium text-warning">
                          {x("noRate")}
                          {" · "}
                        </span>
                      ) : (
                        record.currency !== "BRL" && (
                          <>
                            ≈ <MoneyValue value={record.value} />
                            {" · "}
                          </>
                        )
                      )}
                      <time dateTime={record.date}>
                        {recordDay(record.date)}
                      </time>
                    </p>
                  </div>
                </div>
                <ChevronRight
                  aria-hidden="true"
                  className="-ms-1 size-4 shrink-0 self-center text-muted-foreground transition-transform group-hover:translate-x-0.5 max-sm:hidden motion-reduce:transform-none motion-reduce:transition-none"
                />
              </li>
            );
          })}
        </ul>
      </Card>
      {left > 0 && (
        <div className="mt-2 flex justify-center">
          <Button ref={setButton} variant="ghost" onClick={show}>
            {x("showMore", { count: left })}
          </Button>
        </div>
      )}
    </>
  );
}
