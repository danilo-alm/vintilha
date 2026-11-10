import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";
export async function GET(request: Request) {
  return privateHttp(request, false, async (app, cookie) => {
    const batches = await app.imports.list(cookie);
    const accountIds = new Set(
      batches
        .filter((batch) => batch.target.type !== "card")
        .map((batch) => batch.target.id)
        .filter((id): id is string => id !== null),
    );
    const cardIds = new Set(
      batches
        .filter((batch) => batch.target.type === "card")
        .map((batch) => batch.target.id)
        .filter((id): id is string => id !== null),
    );
    const [accounts, cards] = await Promise.all([
      accountIds.size ? app.accounts.list(cookie) : Promise.resolve([]),
      cardIds.size ? app.cards.list(cookie) : Promise.resolve([]),
    ]);
    return json({
      batches: batches.map(
        ({ id, target, format, fileName, recordedAt, counts }) => ({
          id,
          target,
          format,
          fileName,
          recordedAt,
          counts,
        }),
      ),
      accounts: accounts
        .map(({ id, nickname, institutionId }) => ({
          id,
          nickname,
          institutionId,
        }))
        .filter((account) => accountIds.has(account.id)),
      cards: cards
        .map(({ id, nickname, institutionId }) => ({
          id,
          nickname,
          institutionId,
        }))
        .filter((card) => cardIds.has(card.id)),
    });
  });
}
export async function POST(request: Request) {
  return privateHttp(request, true, async (app, cookie) =>
    json({
      batch: await app.imports.commit(
        cookie,
        await readJson(request, 5_000_000),
      ),
    }),
  );
}
