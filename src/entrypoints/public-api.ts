import "server-only";
import { application } from "@/bootstrap/application";
import { tokenSession } from "@/adapters/identity/api-tokens";
import {
  isApplicationFailure,
  ApplicationFailure,
} from "@/modules/access/application/access";
import type { TokenScope } from "@/modules/api-tokens/application/tokens";
import { json } from "./http";

export type Application = Awaited<ReturnType<typeof application>>;
export async function tokenContext(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(\S+)$/iu.exec(header);
  if (!match) throw new ApplicationFailure("unauthenticated");
  const app = await application();
  const session = tokenSession(match[1]!);
  const scopes = await app.access.tokenScopes(session);
  return { app, session, scopes };
}
const codes = {
  invalid: 400,
  unauthenticated: 401,
  forbidden: 403,
  notFound: 404,
  conflict: 409,
  capacity: 429,
  passwordChangeRequired: 403,
  serviceUnavailable: 503,
} as const;
/** Read-only public API: authenticated by token, restricted by scope, same use cases as the UI. */
export async function publicApi(
  request: Request,
  scope: TokenScope,
  operation: (app: Application, session: string) => Promise<unknown>,
) {
  try {
    const { app, session, scopes } = await tokenContext(request);
    if (!scopes.includes(scope)) throw new ApplicationFailure("forbidden");
    return json({ data: await operation(app, session) });
  } catch (error) {
    if (isApplicationFailure(error))
      return json({ error: error.code }, codes[error.code]);
    return json({ error: "unavailable" }, 503);
  }
}
