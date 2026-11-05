import { json, readJson } from "@/entrypoints/http";
import { tokenContext } from "@/entrypoints/public-api";
import { handleMcp } from "@/modules/api-tokens/mcp";
import { isApplicationFailure } from "@/modules/access/application/access";

export async function POST(request: Request) {
  try {
    const { app, session, scopes } = await tokenContext(request);
    const response = await handleMcp(
      await readJson(request, 64000),
      app as never,
      session,
      scopes,
    );
    // A notification is accepted without a response body, as the protocol requires.
    return response ? json(response) : new Response(null, { status: 202 });
  } catch (error) {
    if (isApplicationFailure(error))
      return json(
        { error: error.code },
        error.code === "unauthenticated" ? 401 : 400,
      );
    return json({ error: "unavailable" }, 503);
  }
}
/** Stateless server: there is no event stream to open or session to close. */
export async function GET() {
  return new Response(null, { status: 405, headers: { Allow: "POST" } });
}
export async function DELETE() {
  return new Response(null, { status: 405, headers: { Allow: "POST" } });
}
