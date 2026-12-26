import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { privatePage } from "@/entrypoints/application";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { isApplicationFailure } from "@/modules/access/application/access";
import { EvidenceView } from "@/modules/transactions/components/evidence-view";
import { metricKeys, type Metric } from "@/modules/transactions/domain/ledger";
import {
  filtersFromQuery,
  pageQuery,
} from "@/modules/transactions/presentation/filters-query";
import {
  inEveryDate,
  inMonth,
  ledgerHref,
  wholeMonth,
} from "@/modules/transactions/presentation/ledger-period";
import { evidenceMonths } from "@/modules/transactions/read-models/evidence-months";

export default async function EvidencePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { ledger, accounts, cookie } = await privatePage();
  const t = await getTranslations("LedgerFlow");
  let query = pageQuery(await searchParams);
  const metric = query.get("metric") as Metric;
  query.delete("metric");
  // Coming from a month, that month opens and the others stay beside it.
  const from = wholeMonth(query.get("from"), query.get("to"));
  const wanted = from ?? query.get("month");
  query.delete("month");
  if (from) query = inEveryDate(query);
  // An address without a valid indicator is still a page: it keeps its title and the way back.
  const invalid = (
    <>
      <PageHeader
        back={{ href: ledgerHref(query), label: t("title") }}
        title={t("evidenceBadge")}
      />
      <Notice tone="danger" role="alert">
        {t("evidenceMissing")}
      </Notice>
      <Button asChild className="mt-3">
        <Link href="/app/transactions">{t("seeEntries")}</Link>
      </Button>
    </>
  );
  if (!metricKeys.includes(metric)) return invalid;
  let result;
  try {
    result = await ledger.query(cookie, filtersFromQuery(query));
  } catch (error) {
    if (isApplicationFailure(error)) return invalid;
    throw error;
  }
  const months = evidenceMonths(result.breakdown[metric], metric);
  const month =
    months.months.find((item) => item.month === wanted) ?? months.months[0];
  const listed = new Set(month?.legs.map(({ entryId }) => entryId));
  return (
    <EvidenceView
      metric={metric}
      query={query.toString()}
      back={ledgerHref(month ? inMonth(query, month.month) : query)}
      total={months.total}
      accountCount={months.accounts}
      months={months.months.map(({ month, amount, share }) => ({
        month,
        amount,
        share,
      }))}
      selected={month?.month ?? null}
      result={{
        entries: result.entries.filter(({ id }) => listed.has(id)),
        evidence: month?.legs ?? [],
        pending: [],
        unconverted: [],
        filters: result.filters,
      }}
      accounts={await accounts.list(cookie)}
      labels={await ledger.labels(cookie)}
    />
  );
}
