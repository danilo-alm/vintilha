import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";
export async function GET(request: Request) {
  return privateHttp(request, false, async (app, cookie) =>
    json({ schedules: await app.reports.schedules(cookie) }),
  );
}
export async function POST(request: Request) {
  return privateHttp(request, true, async (app, cookie) =>
    json({
      schedule: await app.reports.createSchedule(
        cookie,
        await readJson(request),
      ),
    }),
  );
}
