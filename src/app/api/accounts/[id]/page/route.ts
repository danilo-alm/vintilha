import { privateHttp } from "@/entrypoints/application";
import { json } from "@/entrypoints/http";
import { accountDetailPage } from "@/modules/accounts/read-models/account-detail";
import { todayInBrazil } from "@/lib/brazil-date";
import {
  accountViewFilter,
  normalizeAccountView,
} from "@/modules/transactions/presentation/account-history";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context) {
  const url = new URL(request.url);
  const view = normalizeAccountView(url.searchParams.get("view"));
  return privateHttp(request, false, async (app, cookie) => {
    const id = (await context.params).id;
    const filter = accountViewFilter(view);
    // Keep repository reads sequential; this page joins several aggregates and must not
    // fan them out against the shared PostgreSQL pool during concurrent visits.
    const account = await app.accounts.get(cookie, id);
    const summary = await app.balances.summary(cookie, id);
    const result = await app.ledger.query(cookie, { accountId: id, ...filter });
    const allAccounts = await app.accounts.list(cookie);
    const labels = await app.ledger.labels(cookie);
    const reconciliations = await app.reconciliations.list(cookie, id);
    return json(
      accountDetailPage(
        { account, summary, result, allAccounts, labels, reconciliations },
        { id, today: todayInBrazil(), view, filter },
      ),
    );
  });
}
