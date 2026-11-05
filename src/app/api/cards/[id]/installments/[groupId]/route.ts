import { privateHttp } from "@/entrypoints/application";
import { json } from "@/entrypoints/http";
type Context = { params: Promise<{ id: string; groupId: string }> };
export async function DELETE(request: Request, context: Context) {
  return privateHttp(request, true, async (app, cookie) =>
    json(
      await app.cards.unlinkInstallments(
        cookie,
        (await context.params).id,
        (await context.params).groupId,
      ),
    ),
  );
}
