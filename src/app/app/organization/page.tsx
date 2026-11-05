import { privatePage } from "@/entrypoints/application";
import { Organization } from "@/modules/transactions/components/organization";
import { entryParts } from "@/modules/transactions/domain/ledger";
import { pageQuery } from "@/modules/transactions/presentation/filters-query";

export default async function LabelsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { ledger, accounts, cookie } = await privatePage();
  const labels = await ledger.labels(cookie),
    rules = await ledger.rules(cookie),
    list = await accounts.list(cookie),
    { entries } = await ledger.query(cookie);
  // How many records each label touches: deleting one in use asks for a replacement.
  const usage: Record<string, number> = {};
  for (const entry of entries)
    for (const id of new Set([
      ...entryParts(entry).map((part) => part.categoryId),
      ...entry.tagIds,
    ]))
      if (id) usage[id] = (usage[id] ?? 0) + 1;
  return (
    <Organization
      labels={labels}
      rules={rules}
      accounts={list.map(({ id, nickname }) => ({ id, nickname }))}
      usage={usage}
      initialTab={
        pageQuery(await searchParams).get("tab") === "rules"
          ? "rules"
          : undefined
      }
    />
  );
}
