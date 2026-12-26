"use client";

import { useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { SearchX } from "lucide-react";
import { ShareBar } from "@/components/financial/share-bar";
import { useFinancialPrivacy } from "@/components/financial/privacy-provider";
import { MerchantsIcon } from "@/components/icons";
import { AreaHead } from "@/components/ui/area-nav";
import { AreaPreviews } from "@/components/ui/area-swipe";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadFailure } from "@/components/ui/load-failure";
import { Panel } from "@/components/ui/panel";
import { SearchInput } from "@/components/ui/search-input";
import { usePayees } from "@/lib/entity-selectors";
import { useMonthName, useRecordDay } from "@/lib/use-day-month";
import { useGradualList } from "@/lib/use-gradual-list";
import { cn } from "@/lib/utils";
import { normalized } from "../domain/ledger";
import { payeeHref, payeesHref } from "../presentation/payee-href";
import { payeeRanking } from "../read-models/payees";
import { useLedgerTabs } from "./ledger-tabs";
import { MoneyValue } from "./money-value";
import { PayeesPageSkeleton } from "./payees-page-skeleton";
import { TransactionsPageSkeleton } from "./transactions-page-skeleton";

export function PayeesPageClient() {
  const t = useTranslations("Payees");
  const flow = useTranslations("LedgerFlow");
  const tabs = useLedgerTabs();
  const monthName = useMonthName();
  const { data, error, retry } = usePayees();
  const [search, setSearch] = useState("");
  const query = normalized(search);
  const head = (
    <AreaHead title={flow("title")} description={t("intro")} items={tabs} />
  );
  if (error)
    return (
      <>
        {head}
        <LoadFailure title={t("loadFailed")} onRetry={retry} />
      </>
    );
  if (!data) return <PayeesPageSkeleton />;
  if (data.length === 0)
    return (
      <>
        {head}
        <EmptyState
          icon={MerchantsIcon}
          title={t("emptyTitle")}
          description={t("emptyNote")}
        />
      </>
    );
  const found = data.filter(({ key }) => key.includes(query));
  const ranking = payeeRanking(found);
  const since = (date: string | null) => (date ? monthName(date) : "");
  return (
    <AreaPreviews
      value={{
        "/app/transactions": <TransactionsPageSkeleton />,
        [payeesHref]: <PayeesPageSkeleton />,
      }}
    >
      {head}
      <div className="space-y-3 sm:space-y-4">
        <div className="sm:max-w-82.5">
          <label htmlFor="payee-search" className="sr-only">
            {t("search")}
          </label>
          <SearchInput
            id="payee-search"
            maxLength={120}
            autoComplete="off"
            placeholder={t("search")}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <p role="status" className="sr-only">
          {query ? t("found", { count: found.length }) : ""}
        </p>
        {found.length === 0 && (
          <EmptyState
            icon={SearchX}
            title={t("noMatchTitle")}
            description={t("noMatchNote")}
          />
        )}
        {ranking.out.items.length > 0 && (
          <Panel
            title={t("outTitle")}
            description={t("totalsHelp")}
            note={t("outNote", {
              count: ranking.out.items.length,
              since: since(ranking.out.since),
            })}
          >
            <Ranking
              name="out"
              query={query}
              title={t("outTitle")}
              items={ranking.out.items}
            />
          </Panel>
        )}
        {ranking.in.items.length > 0 && (
          <Panel
            title={t("inTitle")}
            note={t("inNote", {
              count: ranking.in.items.length,
              since: since(ranking.in.since),
            })}
          >
            <Ranking
              name="in"
              query={query}
              title={t("inTitle")}
              items={ranking.in.items}
            />
          </Panel>
        )}
      </div>
    </AreaPreviews>
  );
}

const columns =
  "@min-[44rem]:grid-cols-[minmax(0,32fr)_minmax(0,36fr)_4rem_7rem_8.5rem]";

/** Everyone by value: a table where there is room, two lines a row where there is not. */
function Ranking({
  name,
  query,
  title,
  items,
}: {
  name: "out" | "in";
  query: string;
  title: string;
  items: ReturnType<typeof payeeRanking>["out"]["items"];
}) {
  const t = useTranslations("Payees");
  const { hidden } = useFinancialPrivacy();
  const recordDay = useRecordDay();
  const { shown, left, show, setButton } = useGradualList(
    items,
    `payees|${name}|${query}`,
  );
  return (
    <div className="@container">
      <div
        aria-hidden="true"
        className={cn(
          "hidden gap-x-5 border-b border-foreground pt-1 pb-2 text-[13px] leading-[1.125rem] text-muted-foreground @min-[44rem]:grid",
          columns,
        )}
      >
        <span>{t("columnPayee")}</span>
        <span />
        <span className="text-end">{t("columnTimes")}</span>
        <span className="text-end">{t("columnLast")}</span>
        <span className="text-end">{t("columnTotal")}</span>
      </div>
      <ul aria-label={title}>
        {shown.map((payee, index) => {
          const id = `payee-${name}-${index}`;
          const last = recordDay(payee.last);
          return (
            <li
              key={payee.key}
              className={cn(
                "relative -mx-2 grid min-h-11 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-1.5 rounded-lg px-2 py-2.5 text-[15px] leading-5 transition-colors hover:bg-subtle/60 not-last:after:absolute not-last:after:inset-x-2 not-last:after:bottom-0 not-last:after:border-b not-last:after:border-divider",
                columns,
              )}
            >
              <Link
                href={payeeHref(payee.name)}
                aria-describedby={`${id}-total ${id}-times`}
                className="min-w-0 font-medium [overflow-wrap:anywhere] before:absolute before:inset-0 before:rounded-lg focus-visible:outline-none focus-visible:before:ring-2 focus-visible:before:ring-primary focus-visible:before:ring-inset"
              >
                {payee.name}
              </Link>
              <ShareBar
                size="sm"
                className="max-w-none @max-[44rem]:order-3"
                parts={[
                  {
                    key: name,
                    share: payee.share,
                    fill: name === "in" ? "income" : "trail",
                  },
                ]}
              />
              <span
                id={`${id}-times`}
                className="order-4 min-w-31 text-end text-[13px] leading-[1.125rem] whitespace-nowrap text-muted-foreground @min-[44rem]:hidden"
              >
                {t("cardMeta", { count: payee.count, date: last })}
              </span>
              <span
                aria-hidden="true"
                className="hidden text-end tabular-nums @min-[44rem]:block"
              >
                {payee.count}
              </span>
              <span
                aria-hidden="true"
                className="hidden text-end whitespace-nowrap @min-[44rem]:block"
              >
                {last}
              </span>
              <span
                id={`${id}-total`}
                className={cn(
                  "text-end font-semibold @max-[44rem]:order-2",
                  name === "in" && !hidden && "text-success",
                )}
              >
                <MoneyValue value={payee.amount} />
              </span>
            </li>
          );
        })}
      </ul>
      {left > 0 && (
        <Button
          ref={setButton}
          variant="soft"
          className="mt-3 w-full @min-[44rem]:w-auto"
          onClick={show}
        >
          {t("showMore", { count: left })}
        </Button>
      )}
    </div>
  );
}
