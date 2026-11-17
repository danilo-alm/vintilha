import { privateHttp } from "@/entrypoints/application";
import { json } from "@/entrypoints/http";
import { cardDetailPage } from "@/modules/cards/read-models/cards";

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
      return json(cardDetailPage(view, allAccounts, labels));
    },
  );
}
