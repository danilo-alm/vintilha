import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";
import { ApplicationFailure } from "@/modules/access/application/access";
import { z } from "zod";
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return privateHttp(request, true, async (app, cookie) => {
    const { id } = await context.params;
    if (!z.string().uuid().safeParse(id).success)
      throw new ApplicationFailure("invalid");
    if (
      !z
        .object({})
        .strict()
        .safeParse(await readJson(request)).success
    )
      throw new ApplicationFailure("invalid");
    return json(await app.openFinance.preview(cookie, id));
  });
}
