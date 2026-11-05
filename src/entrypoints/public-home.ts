import "server-only";
import { headers } from "next/headers";
import { application } from "@/bootstrap/application";
import { destination } from "@/modules/administration/application/administration";

/** Only a destination leaves this boundary; no financial data is read. */
export async function publicHomeDestination() {
  const cookie = (await headers()).get("cookie") ?? undefined;
  if (!cookie) return "/login" as const;
  try {
    const app = await application();
    return destination(await app.access.identity(cookie));
  } catch {
    // Invalid sessions, denied ownership and private-runtime failures must not
    // take the public presentation offline or grant access to private data.
    return "/login" as const;
  }
}
