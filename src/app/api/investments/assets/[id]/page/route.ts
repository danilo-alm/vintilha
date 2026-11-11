import { privateHttp } from "@/entrypoints/application";
import { json } from "@/entrypoints/http";
import { todayInBrazil } from "@/lib/brazil-date";
import { marketIneligibility } from "@/modules/investments/application/market";
import { positionsAt } from "@/modules/investments/domain/performance";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context) {
  return privateHttp(request, false, async (app, cookie) => {
    const { id } = await context.params;
    // These use cases can each read the private PostgreSQL store. Keep one read at a time so a
    // single detail request does not reserve several pool connections concurrently.
    const view = await app.investments.asset(cookie, id);
    const allAccounts = await app.accounts.list(cookie);
    const operations = await app.investments.operations(cookie, id);
    const events = await app.investments.events(cookie, id);
    const portfolio = await app.investments.portfolio(cookie);
    const market = await app.investmentMarket.status(cookie);
    const accounts = allAccounts.map(
      ({ id: accountId, nickname, type, archived }) => ({
        id: accountId,
        nickname,
        type,
        archived,
      }),
    );
    const brokers = accounts
      .filter((account) => !account.archived && account.type === "investment")
      .map(({ id: accountId, nickname }) => ({
        id: accountId,
        nickname,
      }));
    const accountNames = Object.fromEntries(
      accounts.map(({ id: accountId, nickname }) => [accountId, nickname]),
    );
    const holding = portfolio.holdings.find((item) => item.assetId === id);
    const { realized } = positionsAt(
      view.declarations,
      operations,
      events,
      portfolio.date,
    );
    const linkedIds = new Set(
      view.incomes.map((item) => item.ledgerEntryId).filter(Boolean),
    );
    const credits = (
      await app.ledger.query(cookie, { kind: "income", status: "posted" })
    ).entries;
    const creditSuggestions = Object.fromEntries(
      view.incomes.map(({ income }) => [
        income.id,
        credits
          .filter(
            (credit) =>
              !linkedIds.has(credit.id) &&
              (!income.accountId || credit.accountId === income.accountId) &&
              Math.abs(
                new Date(credit.date).getTime() -
                  new Date(income.date).getTime(),
              ) <=
                7 * 86_400_000,
          )
          .slice(0, 3)
          .map(({ id: creditId, date, amount }) => ({
            id: creditId,
            date,
            amount,
          })),
      ]),
    );
    const projectedView = {
      asset: {
        id: view.asset.id,
        name: view.asset.name,
        ticker: view.asset.ticker,
        assetClass: view.asset.assetClass,
        listed: view.asset.listed,
        currency: view.asset.currency,
        version: view.asset.version,
        archived: view.asset.archived,
      },
      declarations: view.declarations.map((declaration) => ({
        id: declaration.id,
        version: declaration.version,
        assetId: declaration.assetId,
        accountId: declaration.accountId,
        effectiveDate: declaration.effectiveDate,
        quantity: declaration.quantity,
        costTotal: declaration.costTotal,
        cause: declaration.cause,
        note: declaration.note,
        registeredAt: declaration.registeredAt,
        difference: declaration.difference,
      })),
      quotes: view.quotes,
      incomes: view.incomes,
    };
    const holdingSummary = holding
      ? {
          ...holding,
          accounts: holding.accounts.map(({ accountId, quantity }) => ({
            accountId,
            quantity,
          })),
        }
      : undefined;
    return json({
      view: projectedView,
      operations: operations.map((operation) => ({
        id: operation.id,
        version: operation.version,
        assetId: operation.assetId,
        accountId: operation.accountId,
        type: operation.type,
        date: operation.date,
        quantity: operation.quantity,
        unitPrice: operation.unitPrice,
        grossTotal: operation.grossTotal,
        costs: operation.costs,
        note: operation.note,
        source: operation.source,
        total: operation.total,
      })),
      events,
      brokers,
      accountNames,
      holding: holdingSummary,
      realized,
      market: { configured: market.configured, source: market.source },
      ineligible: marketIneligibility(view.asset),
      creditSuggestions,
      today: todayInBrazil(),
    });
  });
}
