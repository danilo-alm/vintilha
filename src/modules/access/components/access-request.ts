import { clearPrivateQueryCache } from "@/lib/private-query-client";

export const postAccess = (path: string, body: unknown) =>
  fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

/** Minutes to wait after a refusal by limit; null for any other answer. */
export const minutesToWait = (response: Response) =>
  response.status === 429
    ? Math.max(
        1,
        Math.ceil(Number(response.headers.get("Retry-After")) / 60) || 1,
      )
    : null;

/** A full navigation discards state from the previous identity. */
export function enterApplication() {
  clearPrivateQueryCache();
  window.location.assign(new URL("/access", window.location.origin).href);
}
