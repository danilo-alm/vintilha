import { publicApi } from "@/entrypoints/public-api";

export async function GET(request: Request) {
  return publicApi(request, "ledger", async (app, session) => {
    const search = Object.fromEntries(new URL(request.url).searchParams);
    void search;
    return app.ledger.query(session, search);
  });
}
