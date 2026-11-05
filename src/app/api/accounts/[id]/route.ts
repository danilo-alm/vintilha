import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";
import { accountChangeSchema } from "@/modules/accounts/application/validation";
import { ApplicationFailure } from "@/modules/access/application/access";

type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, context: Context) {
  return privateHttp(request, false, async ({ accounts }, cookie) =>
    json({ account: await accounts.get(cookie, (await context.params).id) }),
  );
}
export async function PATCH(request: Request, context: Context) {
  return privateHttp(request, true, async ({ accounts }, cookie) => {
    const parsed = accountChangeSchema.safeParse(await readJson(request));
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const { id } = await context.params,
      change = parsed.data;
    return json({
      account:
        change.action === "edit"
          ? await accounts.update(cookie, id, change.version, change.details)
          : await accounts.archive(cookie, id, change.version, change.archived),
    });
  });
}
