import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return privateHttp(request, true, async ({ cards }, cookie) =>
    json(
      {
        charge: await cards.addCharge(
          cookie,
          (await context.params).id,
          await readJson(request),
        ),
      },
      201,
    ),
  );
}
