"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { SearchX } from "lucide-react";
import { MerchantsIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { CollectionCard } from "@/components/ui/collection-card";
import { EmptyState } from "@/components/ui/empty-state";
import { IconTile } from "@/components/ui/icon-tile";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { SearchInput } from "@/components/ui/search-input";
import { usePayees } from "@/lib/entity-selectors";
import { useRecordDay } from "@/lib/use-day-month";
import { useGradualList } from "@/lib/use-gradual-list";
import { normalized } from "../domain/ledger";
import { payeeHref } from "../presentation/payee-href";
import { MoneyValue } from "./money-value";
import { PayeesPageSkeleton } from "./payees-page-skeleton";

export function PayeesPageClient() {
  const t = useTranslations("Payees");
  const flow = useTranslations("LedgerFlow");
  const recordDay = useRecordDay();
  const { data, error, retry } = usePayees();
  const [search, setSearch] = useState("");
  const query = normalized(search);
  const found = (data ?? []).filter(({ key }) => key.includes(query));
  const { shown, left, show, setButton } = useGradualList(
    found,
    `payees|${query}`,
  );
  const header = (
    <PageHeader
      back={{ href: "/app/transactions", label: flow("back") }}
      title={t("title")}
      description={t("intro")}
    />
  );
  if (error)
    return (
      <>
        {header}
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
  if (!data) return <PayeesPageSkeleton />;
  if (data.length === 0)
    return (
      <>
        {header}
        <EmptyState
          icon={MerchantsIcon}
          title={t("emptyTitle")}
          description={t("emptyNote")}
        />
      </>
    );
  return (
    <>
      {header}
      <div className="sm:max-w-sm">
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
      {found.length === 0 ? (
        <EmptyState
          className="mt-3"
          icon={SearchX}
          title={t("noMatchTitle")}
          description={t("noMatchNote")}
        />
      ) : (
        <ul className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((payee, index) => {
            const main = payee.figures[0]!;
            return (
              <li key={payee.key} className="min-w-0">
                <CollectionCard
                  id={`payee-${index}`}
                  href={payeeHref(payee.name)}
                  title={payee.name}
                  subtitle={t("cardMeta", {
                    count: payee.count,
                    date: recordDay(payee.last),
                  })}
                  mark={<IconTile icon={MerchantsIcon} />}
                  primary={
                    <>
                      <p className="text-xs leading-4 text-muted-foreground">
                        {t(main)}
                      </p>
                      <p className="mt-0.5 text-xl leading-7 font-semibold tracking-tight">
                        <MoneyValue value={payee[main]} />
                      </p>
                    </>
                  }
                />
              </li>
            );
          })}
        </ul>
      )}
      {left > 0 && (
        <div className="mt-2 flex justify-center">
          <Button ref={setButton} variant="ghost" onClick={show}>
            {t("showMore", { count: left })}
          </Button>
        </div>
      )}
    </>
  );
}
