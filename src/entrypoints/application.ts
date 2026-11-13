import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { application } from "@/bootstrap/application";
import {
  ApplicationFailure,
  isApplicationFailure,
} from "@/modules/access/application/access";
import { json } from "./http";
import { captureCommits } from "@/adapters/postgres/committed-changes";
import { parseEntityIds, withClientIds } from "@/adapters/postgres/client-ids";
import { destination } from "@/modules/administration/application/administration";

export async function privatePage() {
  const app = await application();
  const cookie = (await headers()).get("cookie") ?? undefined;
  try {
    const account = await app.access.identity(cookie);
    if (account.mustChangePassword || account.role === "administrator")
      redirect(destination(account));
    const context = await app.access.authorize(cookie, "accounts:read");
    return { ...app, cookie, tenantId: context.tenantId };
  } catch (error) {
    if (isApplicationFailure(error)) redirect("/login");
    throw error;
  }
}
export async function privateAccount(id: string) {
  const { accounts, cookie } = await privatePage();
  try {
    return await accounts.get(cookie, id);
  } catch (error) {
    if (isApplicationFailure(error) && error.code === "notFound") notFound();
    throw error;
  }
}
export async function privateEntry(id: string) {
  const { ledger, cookie } = await privatePage();
  try {
    return await ledger.get(cookie, id);
  } catch (error) {
    if (isApplicationFailure(error) && error.code === "notFound") notFound();
    throw error;
  }
}
export async function privateHttp(
  request: Request,
  mutation: boolean,
  operation: (
    app: Awaited<ReturnType<typeof application>>,
    cookie: string | undefined,
  ) => Promise<Response>,
) {
  let app: Awaited<ReturnType<typeof application>> | undefined;
  const cookie = request.headers.get("cookie") ?? undefined;
  try {
    if (
      mutation &&
      request.headers.get("origin") !==
        new URL(process.env.APP_URL ?? "").origin
    )
      throw new ApplicationFailure("forbidden");
    app = await application();
    await app.access.authorize(
      cookie,
      mutation ? "accounts:write" : "accounts:read",
    );
    if (!mutation) return await operation(app, cookie);
    const ready = app;
    // Ids a client generated when it ran the same command locally, in the order it used them.
    const ids = parseEntityIds(request.headers.get("x-entity-ids"));
    if (ids === null) throw new ApplicationFailure("invalid");
    const { result, committed } = await withClientIds(ids, () =>
      captureCommits(() => operation(ready, cookie)),
    );
    return await withSync(ready, cookie, result, committed);
  } catch (error) {
    if (isApplicationFailure(error)) {
      const status = (
        {
          invalid: 400,
          unauthenticated: 401,
          forbidden: 403,
          notFound: 404,
          conflict: 409,
          capacity: 429,
          passwordChangeRequired: 403,
          serviceUnavailable: 503,
        } as const
      )[error.code];
      // A conflict answers with the entity as it is now, so both versions can be shown.
      if (error.code === "conflict" && error.subject && app) {
        const current = await app.sync
          .current(cookie, error.subject)
          .catch(() => null);
        return json({ error: error.code, current }, status);
      }
      return json({ error: error.code }, status);
    }
    return json({ error: "unavailable" }, 503);
  }
}

/**
 * Adds `sync: { cursor, changes }` to a confirmed JSON write that changed entities, with their
 * current bodies. The write already committed: if reading them fails, the answer goes without
 * the field and the client catches up through the change feed.
 */
async function withSync(
  app: Awaited<ReturnType<typeof application>>,
  cookie: string | undefined,
  response: Response,
  committed: Awaited<ReturnType<typeof captureCommits>>["committed"],
) {
  if (
    committed.cursor === null ||
    !response.ok ||
    !response.headers.get("content-type")?.startsWith("application/json")
  )
    return response;
  try {
    const body: unknown = await response.clone().json();
    if (!body || typeof body !== "object" || Array.isArray(body))
      return response;
    const sync = await app.sync.written(cookie, {
      cursor: committed.cursor,
      changes: committed.changes,
    });
    return json({ ...body, sync }, response.status);
  } catch {
    return response;
  }
}
