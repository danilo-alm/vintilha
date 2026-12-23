import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { application } from "@/bootstrap/application";
import {
  ApplicationFailure,
  isApplicationFailure,
} from "@/modules/access/application/access";
import { destination } from "@/modules/administration/application/administration";
import { requestLimit } from "@/modules/limits/limits";
import { failureResponse } from "./http";

export async function identityPage(administrator = false) {
  const app = await application();
  const cookie = (await headers()).get("cookie") ?? undefined;
  let account;
  try {
    account = await app.access.identity(cookie);
  } catch (error) {
    if (isApplicationFailure(error)) redirect("/login");
    throw error;
  }
  if (
    administrator &&
    (account.role !== "administrator" || account.mustChangePassword)
  )
    redirect(destination(account));
  return { ...app, account, cookie };
}
export async function identityHttp(
  request: Request,
  mutation: boolean,
  admin: boolean,
  operation: (
    app: Awaited<ReturnType<typeof application>>,
    cookie: string | undefined,
  ) => Promise<Response>,
) {
  try {
    if (
      mutation &&
      request.headers.get("origin") !==
        new URL(process.env.APP_URL ?? "").origin
    )
      throw new ApplicationFailure("forbidden");
    const app = await application(),
      cookie = request.headers.get("cookie") ?? undefined;
    const { userId } = admin
      ? await app.access.administrator(cookie)
      : await app.access.identity(cookie);
    await app.limits.take(requestLimit(request), userId);
    return await operation(app, cookie);
  } catch (error) {
    return failureResponse(error);
  }
}
