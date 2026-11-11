import { privateHttp } from "@/entrypoints/application";
import { json } from "@/entrypoints/http";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  return privateHttp(request, false, async ({ planning }, cookie) =>
    json(
      await planning.projectionPage(cookie, {
        ...(params.has("until") ? { until: params.get("until") } : {}),
        ...(params.get("reserve") === "no"
          ? { deductReservations: "false" }
          : {}),
      }),
    ),
  );
}
