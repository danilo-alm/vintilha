import { application } from "@/bootstrap/application";
import { json } from "@/entrypoints/http";
import { isApplicationFailure } from "@/modules/access/application/access";
import { destination } from "@/modules/administration/application/administration";

function redirectTo(path: string) {
  // This boundary must never stream or mount a React/development client. A
  // reload of an intermediate page can otherwise send a completed login back.
  return new Response(null, {
    status: 303,
    headers: { Location: path, "Cache-Control": "private, no-store" },
  });
}

export async function GET(request: Request) {
  try {
    const app = await application();
    const account = await app.access.identity(
      request.headers.get("cookie") ?? undefined,
    );
    return redirectTo(destination(account));
  } catch (error) {
    if (isApplicationFailure(error)) return redirectTo("/login");
    return json({ error: "unavailable" }, 503);
  }
}
