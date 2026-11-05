export type AdminFailure =
  "invalid" | "forbidden" | "notFound" | "conflict" | "capacity" | "failure";
const failures: Record<number, AdminFailure> = {
  400: "invalid",
  403: "forbidden",
  404: "notFound",
  409: "conflict",
  429: "capacity",
};
/** The panel's writes answer with a status only; each form decides what that status means to the person. */
export async function adminRequest<Body = unknown>(
  url: string,
  method: "POST" | "PATCH" | "DELETE",
  body: unknown,
): Promise<{ ok: true; body: Body } | { ok: false; failure: AdminFailure }> {
  try {
    const response = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok)
      return { ok: false, failure: failures[response.status] ?? "failure" };
    return { ok: true, body: (await response.json()) as Body };
  } catch {
    return { ok: false, failure: "failure" };
  }
}
