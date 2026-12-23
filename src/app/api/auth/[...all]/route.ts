import { application } from "@/bootstrap/application";
import { clientAddress } from "@/bootstrap/runtime-config";
import { failureResponse, json, readJson } from "@/entrypoints/http";
import { ApplicationFailure } from "@/modules/access/application/access";

const secondFactorPaths = [
  "two-factor/verify-totp",
  "two-factor/verify-backup-code",
];
type Limits = Awaited<ReturnType<typeof application>>["limits"];

/**
 * Counts a password or code attempt before the costly check. Failures count per account, so
 * changing address does not help to guess; the wider per-account rule keeps one address from
 * easily locking someone else out. Returns what forgets the attempts after a success.
 */
async function countAttempt(limits: Limits, request: Request, who: string) {
  const address = clientAddress(request);
  await (address
    ? limits.take("attemptAddress", address)
    : limits.take("attemptEveryone", "everyone"));
  const subject = `${who}|${address ?? ""}`;
  await limits.take("attempt", subject);
  if (address) await limits.take("attemptAccount", who);
  return () => limits.clear("attempt", subject);
}
function attemptSubject(path: string, body: unknown, request: Request) {
  if (path === "sign-in/email") {
    const email = (body as { email?: unknown } | null)?.email;
    return `email:${typeof email === "string" ? email.trim().toLowerCase().slice(0, 254) : ""}`;
  }
  // The pending sign-in is known only by its cookie.
  return secondFactorPaths.includes(path)
    ? `challenge:${request.headers.get("cookie") ?? ""}`
    : null;
}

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
      // These confirm the password: a stolen session must not serve to guess it.
      if (request.method === "POST")
        await app.limits.take("attempt", `member:${account.userId}`);
    }
    const body = request.method === "POST" ? await readJson(request) : null;
    const subject =
      request.method === "POST" ? attemptSubject(path, body, request) : null;
    const forget = subject
      ? await countAttempt(app.limits, request, subject)
      : null;
    const result = await app.auth.handler(
      body === null
        ? request
        : new Request(request.url, {
            method: "POST",
            headers: request.headers,
            body: JSON.stringify(body),
          }),
    );
    // A right password that still needs the second factor keeps the count.
    if (forget && result.ok) {
      const answer = await result
        .clone()
        .json()
        .catch(() => null);
      if (!answer?.twoFactorRedirect) await forget();
    }
    result.headers.set("Cache-Control", "private, no-store");
    return result;
  } catch (error) {
    return failureResponse(error);
  }
}
export const GET = handle;
export const POST = handle;
