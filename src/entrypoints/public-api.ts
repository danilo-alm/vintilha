import "server-only";
import { application } from "@/bootstrap/application";
import { withRequestSession } from "@/adapters/identity/request-session";
import { tokenSession } from "@/adapters/identity/api-tokens";
import { ApplicationFailure } from "@/modules/access/application/access";
import type { TokenScope } from "@/modules/api-tokens/application/tokens";
import { failureResponse, json } from "./http";

export type Application = Awaited<ReturnType<typeof application>>;
export async function tokenContext(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(\S+)$/iu.exec(header);
  if (!match) throw new ApplicationFailure("unauthenticated");
  const app = await application();
  const session = tokenSession(match[1]!);
  const scopes = await app.access.tokenScopes(session);
  await app.limits.take("token", session);
  return { app, session, scopes };
}
/** Read-only public API: authenticated by token, restricted by scope, same use cases as the UI. */
export async function publicApi(
  request: Request,
  scope: TokenScope,
  operation: (app: Application, session: string) => Promise<unknown>,
) {
  try {
    const { app, session, scopes } = await tokenContext(request);
    if (!scopes.includes(scope)) throw new ApplicationFailure("forbidden");
    return json({
      data: await withRequestSession(() => operation(app, session)),
    });
  } catch (error) {
    return failureResponse(error);
  }
}
