import { publicApi } from "@/entrypoints/public-api";

export async function GET(request: Request) {
  return publicApi(request, "planning", async (app, session) => {
    const search = Object.fromEntries(new URL(request.url).searchParams);
    void search;
    return app.planning.budgets(session, search);
  });
}
