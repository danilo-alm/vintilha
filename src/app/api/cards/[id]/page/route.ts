import { privateHttp } from "@/entrypoints/application";
import { json } from "@/entrypoints/http";
import type { Card, Charge } from "@/modules/cards/domain/card";

type Context = { params: Promise<{ id: string }> };

/** The authorized card-detail snapshot shared by the card and charge pages. */
export async function GET(request: Request, context: Context) {
  return privateHttp(
    request,
    false,
    async ({ cards, accounts, ledger }, cookie) => {
      const id = (await context.params).id;
      const view = await cards.invoices(cookie, id);
      const allAccounts = await accounts.list(cookie);
      const labels = await ledger.labels(cookie);
      const card = safeCard(view.card);
      return json({
        card,
        invoices: view.invoices.map(
          ({
            cycle,
            status,
            opening,
            closing,
            due,
            total,
            paid,
            outstanding,
            items,
            payments,
          }) => ({
            cycle,
            status,
            opening,
            closing,
            due,
            total,
            paid,
            outstanding,
            items,
            payments: payments.map(({ entryId, date, amount }) => ({
              entryId,
              date,
              amount,
            })),
          }),
        ),
        limit: view.limit,
        charges: view.charges.map(safeCharge),
        obligations: view.obligations,
        installmentCandidates: view.installmentCandidates,
        today: view.today,
        accounts: allAccounts
          .filter((account) => !account.archived)
          .map(({ id: accountId, nickname }) => ({
            id: accountId,
            nickname,
          })),
        categories: labels
          .filter((label) => label.type === "category")
          .map(({ id: labelId, name }) => ({ id: labelId, name })),
      });
    },
  );
}

function safeCard(card: Card) {
  const safe = { ...card };
  delete safe.connectionReference;
  delete safe.connectionImports;
  return safe;
}

function safeCharge(charge: Charge) {
  const { requestId, externalId, ...safe } = charge;
  void requestId;
  void externalId;
  return safe;
}
