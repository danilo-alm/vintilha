import { privateHttp } from "@/entrypoints/application";
import { json } from "@/entrypoints/http";

export async function GET(request: Request) {
  const month = new URL(request.url).searchParams.get("month");
  return privateHttp(request, false, async ({ cards, accounts }, cookie) => {
    const [collection, allAccounts] = await Promise.all([
      cards.collection(cookie, month === null ? {} : { month }),
      accounts.list(cookie),
    ]);
    return json({
      ...collection,
      accounts: allAccounts
        .filter((account) => !account.archived)
        .map(({ id, nickname }) => ({ id, nickname })),
    });
  });
}
