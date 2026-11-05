import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return privateHttp(request, true, async ({ planning }, cookie) =>
    json({
      recurrence: await planning.changeRecurrence(
        cookie,
        (await context.params).id,
        await readJson(request),
      ),
    }),
  );
}
