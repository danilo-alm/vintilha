"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useFinancialPrivacy } from "@/components/financial/privacy-provider";
import { Anchor, AnchorFigure } from "@/components/financial/anchor";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LoadFailure } from "@/components/ui/load-failure";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { usePayeeDetail } from "@/lib/entity-selectors";
import { useMonthName } from "@/lib/use-day-month";
import { useGradualList } from "@/lib/use-gradual-list";
import { cn } from "@/lib/utils";
import { payeesHref } from "../presentation/payee-href";
import { payeeLayout } from "../presentation/payee-layout";
import type { PayeeRecord } from "../read-models/payees";
import { MoneyValue } from "./money-value";
import { PayeeColumns } from "./payee-columns";
import { PayeeDetailSkeleton } from "./payee-detail-skeleton";

type Context = NonNullable<ReturnType<typeof usePayeeDetail>["data"]>;

export function PayeeDetailClient() {
  const name = useSearchParams().get("name") ?? "";
  const t = useTranslations("Payees");
  const monthName = useMonthName();
  const { data, error, retry } = usePayeeDetail(name);
  const back = { href: payeesHref, label: t("title") };
  if (error)
    return (
      <>
        <PageHeader back={back} title={name || t("title")} />
        <LoadFailure title={t("loadFailed")} onRetry={retry} />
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
          <Link href={payeesHref}>{t("seePayees")}</Link>
        </Button>
      </>
    );
  const { pending, isolated, unconverted } = payee.left;
  const leftOut = [
    pending > 0 && t("leftPending", { count: pending }),
    isolated > 0 && t("leftIsolated", { count: isolated }),
    unconverted > 0 && t("leftUnconverted", { count: unconverted }),
  ].filter(Boolean);
  const place =
    data.accounts.find(({ id }) => id === payee.placeId) ??
    data.cards.find(({ id }) => id === payee.placeId);
  const category = data.labels.find(({ id }) => id === payee.categoryId);
  const note = [
    place?.nickname,
    category && t("inCategory", { name: category.name }),
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <>
      <PageHeader back={back} title={payee.name} />
      <div className={payeeLayout}>
        <Panel title={t("records")} note={note || undefined}>
          <Records key={name} name={name} {...data} payee={payee} />
        </Panel>
        <div className="min-w-0 space-y-3">
          <Anchor bodyClassName="space-y-4">
            {payee.figures.map((figure, index) => (
              <AnchorFigure
                key={figure}
                label={
                  index === 0 && payee.times > 0
                    ? t("sinceTimes", {
                        figure: t(figure),
                        month: monthName(payee.since),
                        count: payee.times,
                      })
                    : t(figure)
                }
                help={
                  index === 0
                    ? t("totalsHelp")
                    : figure === "reimbursed"
                      ? t("reimbursedHelp")
                      : undefined
                }
                value={<MoneyValue value={payee[figure]} />}
              >
                {index === 0 && payee.average !== null && (
                  <p className="mt-1 text-[15px] leading-6 text-muted-foreground">
                    {t.rich("average", {
                      amount: () => <MoneyValue value={payee.average} />,
                    })}
                  </p>
                )}
              </AnchorFigure>
            ))}
            <PayeeColumns payee={payee} />
          </Anchor>
          {leftOut.length > 0 && (
            <Notice role="note">
              {t("leftOut")} {leftOut.join(", ")}
            </Notice>
          )}
        </div>
      </div>
    </>
  );
}

/** Each time, by month: the day says enough when the account and the category are always the same. */
function Records({
  name,
  payee,
  accounts,
  cards,
  labels,
}: { name: string; payee: NonNullable<Context["payee"]> } & Omit<
  Context,
  "payee"
>) {
  const t = useTranslations("Payees");
  const flow = useTranslations("LedgerFlow");
  const x = useTranslations("LedgerExtras");
  const monthName = useMonthName();
  const { hidden } = useFinancialPrivacy();
  const { shown, left, show, setButton } = useGradualList(
    payee.records,
    `payee|${name}`,
  );
  const open = new Set(shown.map(({ source, id }) => `${source}-${id}`));
  const same = payee.placeId !== null && payee.categoryId !== null;
  const long = payee.records.some(({ amount }) => amount.length > 7);
  const detail = (record: PayeeRecord) =>
    [
      record.description !== payee.name && record.description,
      payee.placeId === null &&
        (
          accounts.find(({ id }) => id === record.placeId) ??
          cards.find(({ id }) => id === record.placeId)
        )?.nickname,
      payee.categoryId === null &&
        labels.find(({ id }) => id === record.categoryId)?.name,
      record.isolated && t("installment"),
    ]
      .filter(Boolean)
      .join(", ");
  return (
    <div className="@container">
      {payee.months.map((month) => {
        const records = month.records.filter(({ source, id }) =>
          open.has(`${source}-${id}`),
        );
        if (!records.length) return null;
        return (
          <section
            key={month.month}
            aria-label={monthName(month.month)}
            className="border-divider not-first:border-t max-sm:pb-1 @min-[40rem]:flex @min-[40rem]:gap-5"
          >
            <div className="flex shrink-0 items-baseline justify-between gap-3 pt-3.5 @min-[40rem]:block @min-[40rem]:w-32 @min-[40rem]:py-2.5">
              <h3 className="text-[15px] leading-5 font-semibold first-letter:uppercase">
                {monthName(month.month)}
              </h3>
              <p className="text-sm leading-5 font-medium text-muted-foreground">
                <MoneyValue value={month.net} signed />
              </p>
            </div>
            <ul
              className={cn(
                "min-w-0 flex-1",
                same
                  ? cn(
                      "@min-[40rem]:grid @min-[40rem]:content-center @min-[40rem]:gap-x-4.5",
                      long
                        ? "@min-[40rem]:grid-cols-[repeat(auto-fill,minmax(11rem,1fr))]"
                        : "@min-[40rem]:grid-cols-[repeat(auto-fill,minmax(7.75rem,1fr))]",
                    )
                  : "@min-[52rem]:grid @min-[52rem]:grid-cols-2 @min-[52rem]:gap-x-9",
              )}
            >
              {records.map((record) => {
                const id = `payee-${record.source}-${record.id}`;
                const about = same ? "" : detail(record);
                return (
                  <li
                    key={id}
                    className={cn(
                      "relative -mx-2 flex min-h-11 items-center gap-2 rounded-lg px-2 py-1.5 transition-colors hover:bg-subtle/60",
                      "not-last:after:absolute not-last:after:inset-x-2 not-last:after:bottom-0 not-last:after:border-b not-last:after:border-divider",
                      same && "@min-[40rem]:after:hidden",
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <Link
                        href={
                          record.source === "charge"
                            ? `/app/cards/${record.placeId}/charges/${record.id}`
                            : `/app/transactions/${record.id}`
                        }
                        aria-label={record.description}
                        aria-describedby={`${id}-when ${id}-value`}
                        title={record.description}
                        className="text-[15px] leading-5 before:absolute before:inset-0 before:rounded-lg focus-visible:outline-none focus-visible:before:ring-2 focus-visible:before:ring-primary focus-visible:before:ring-inset"
                      >
                        <time id={`${id}-when`} dateTime={record.date}>
                          {t("onDay", { day: Number(record.date.slice(8)) })}
                        </time>
                      </Link>
                      {record.pending && (
                        <Badge tone="warning" className="ms-2">
                          {flow("pending")}
                        </Badge>
                      )}
                      {about && (
                        <p className="text-[13px] leading-[1.125rem] text-muted-foreground [overflow-wrap:anywhere]">
                          {about}
                        </p>
                      )}
                    </div>
                    <p
                      id={`${id}-value`}
                      className={cn(
                        "shrink-0 text-end text-[15px] leading-5 font-semibold",
                        same && "@min-[40rem]:text-sm",
                        record.kind === "income" && !hidden && "text-success",
                      )}
                    >
                      <MoneyValue
                        value={record.value ?? record.amount}
                        currency={
                          record.value === null ? record.currency : "BRL"
                        }
                        signed
                      />
                      {record.value === null ? (
                        <span className="block text-xs leading-4 font-medium text-warning">
                          {x("noRate")}
                        </span>
                      ) : (
                        record.currency !== "BRL" && (
                          <span className="block text-xs leading-4 font-normal text-muted-foreground">
                            <MoneyValue
                              value={record.amount}
                              currency={record.currency}
                            />
                          </span>
                        )
                      )}
                    </p>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      {left > 0 && (
        <Button
          ref={setButton}
          variant="soft"
          className="mt-3 w-full"
          onClick={show}
        >
          {x("showMore", { count: left })}
        </Button>
      )}
    </div>
  );
}
