import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";
type Context = { params: Promise<{ id: string }> };
export async function PATCH(request: Request, context: Context) {
  return privateHttp(request, true, async ({ reports }, cookie) => {
    const body = (await readJson(request)) as { active?: unknown };
    return json({
      schedule: await reports.setScheduleActive(
        cookie,
        (await context.params).id,
        body.active === true,
      ),
    });
  });
}
