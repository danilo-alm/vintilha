import { privateHttp } from "@/entrypoints/application";
import { json } from "@/entrypoints/http";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const months = params.getAll("month");
  const accountIds = [
    ...new Set([...params.getAll("accountIds"), ...params.getAll("accountId")]),
  ];
  return privateHttp(request, false, async ({ overview }, cookie) =>
    json(
      await overview.page(cookie, {
        ...(months.length === 1 && months[0] ? { month: months[0] } : {}),
        ...(accountIds.length ? { accountIds } : {}),
      }),
    ),
  );
}
