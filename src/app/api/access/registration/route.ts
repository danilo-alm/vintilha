import { application } from "@/bootstrap/application";
import { clientAddress } from "@/bootstrap/runtime-config";
import { failureResponse, json, readJson } from "@/entrypoints/http";
import { ApplicationFailure } from "@/modules/access/application/access";

/** Open sign-up: no session exists yet, so origin and limits stand where `identityHttp` would. */
export async function POST(request: Request) {
  try {
    if (
      request.headers.get("origin") !==
      new URL(process.env.APP_URL ?? "").origin
    )
      throw new ApplicationFailure("forbidden");
    const app = await application();
    const address = clientAddress(request);
    // Before reading the input: the hash of a password is the expensive part.
    await (address
      ? app.limits.take("registration", address)
      : app.limits.take("registrationEveryone", "everyone"));
    await app.registration.create(await readJson(request));
    return json({ created: true }, 201);
  } catch (error) {
    return failureResponse(error);
  }
}
