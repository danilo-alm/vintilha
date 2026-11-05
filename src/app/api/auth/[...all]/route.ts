import { application } from "@/bootstrap/application";
import { json, readJson } from "@/entrypoints/http";
import {
  ApplicationFailure,
  isApplicationFailure,
} from "@/modules/access/application/access";

async function handle(request: Request) {
  try {
    const app = await application();
    const path = new URL(request.url).pathname.slice("/api/auth/".length);
    // Expose only the beta's existing sign-in/session/MFA flows. Password mutation
    // has one atomic application endpoint; no alternate SDK reset/change route.
    const publicPaths = [
      "sign-in/email",
      "sign-out",
      "get-session",
      "two-factor/verify-totp",
      "two-factor/verify-backup-code",
    ];
    const memberPaths = [
      "two-factor/enable",
      "two-factor/disable",
      "two-factor/generate-backup-codes",
      "two-factor/view-backup-codes",
      "two-factor/get-totp-uri",
    ];
    if (!publicPaths.includes(path)) {
      if (!memberPaths.includes(path)) return json({ error: "notFound" }, 404);
      const account = await app.access.identity(
        request.headers.get("cookie") ?? undefined,
      );
      if (account.mustChangePassword)
        throw new ApplicationFailure("passwordChangeRequired");
      if (account.role !== "participant")
        throw new ApplicationFailure("forbidden");
    }
    const normalized =
      request.method === "POST"
        ? new Request(request.url, {
            method: "POST",
            headers: request.headers,
            body: JSON.stringify(await readJson(request)),
          })
        : request;
    const result = await app.auth.handler(normalized);
    result.headers.set("Cache-Control", "private, no-store");
    return result;
  } catch (error) {
    if (isApplicationFailure(error))
      return json(
        { error: error.code },
        error.code === "invalid"
          ? 400
          : error.code === "unauthenticated"
            ? 401
            : 403,
      );
    return json({ error: "unavailable" }, 503);
  }
}
export const GET = handle;
export const POST = handle;
