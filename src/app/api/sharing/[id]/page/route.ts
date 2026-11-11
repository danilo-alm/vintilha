import { privateHttp } from "@/entrypoints/application";
import { json } from "@/entrypoints/http";
import { todayInBrazil } from "@/lib/brazil-date";
import { ApplicationFailure } from "@/modules/access/application/access";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context) {
  return privateHttp(request, false, async (app, cookie) => {
    const { id } = await context.params;
    const overview = await app.sharing.overview(cookie);
    const accountList = await app.accounts.list(cookie);
    const expense = overview.expenses.find((item) => item.id === id);
    const obligation = overview.obligations.find((item) => item.id === id);
    if (!expense && !obligation) throw new ApplicationFailure("notFound");
    const accounts = accountList
      .filter((account) => !account.archived && account.currency === "BRL")
      .map(({ id: accountId, nickname, currency, archived }) => ({
        id: accountId,
        nickname,
        currency,
        archived,
      }));
    return json({
      expense,
      obligation,
      accounts,
      today: todayInBrazil(),
    });
  });
}
