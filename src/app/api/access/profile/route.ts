import { identityHttp } from "@/entrypoints/identity";
import { json, readJson } from "@/entrypoints/http";
import { z } from "zod";
import { ApplicationFailure } from "@/modules/access/application/access";

/** What the settings page shows about the signed-in person. Never the password or MFA secret. */
export async function GET(request: Request) {
  return identityHttp(request, false, false, async (app, cookie) => {
    const session = await app.auth.api.getSession({
      headers: new Headers({ cookie: cookie ?? "" }),
    });
    if (!session) throw new ApplicationFailure("unauthenticated");
    return json({
      name: session.user.name,
      email: session.user.email,
      twoFactorEnabled:
        (session.user as { twoFactorEnabled?: boolean }).twoFactorEnabled ===
        true,
    });
  });
}
const nameSchema = z
  .object({
    name: z
      .string()
      .max(120)
      .trim()
      .min(1)
      .refine((value) => !/[\u0000-\u001f\u007f]/u.test(value)),
  })
  .strict();
/**
 * Changes the name and nothing else. The SDK's own update route stays closed, because its input is
 * not ours to restrict: role, email and password policy keep their controlled flows.
 */
export async function PATCH(request: Request) {
  return identityHttp(request, true, false, async (app, cookie) => {
    const account = await app.access.identity(cookie);
    if (account.mustChangePassword)
      throw new ApplicationFailure("passwordChangeRequired");
    if (account.role !== "participant")
      throw new ApplicationFailure("forbidden");
    const parsed = nameSchema.safeParse(await readJson(request));
    if (!parsed.success) throw new ApplicationFailure("invalid");
    await app.auth.api.updateUser({
      headers: new Headers({ cookie: cookie ?? "" }),
      body: { name: parsed.data.name },
    });
    return json({ name: parsed.data.name });
  });
}
