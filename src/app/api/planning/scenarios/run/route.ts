import { z } from "zod";
import { ApplicationFailure } from "@/modules/access/application/access";
import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";

const body = z.union([
  z.object({ id: z.string().uuid() }).strict(),
  z.object({ draft: z.unknown() }).strict(),
]);
export async function POST(request: Request) {
  // Running a scenario only reads data, but it is a POST carrying a draft: same-origin check applies.
  return privateHttp(request, true, async ({ planning }, cookie) => {
    const parsed = body.safeParse(await readJson(request, 16_384));
    if (!parsed.success) throw new ApplicationFailure("invalid");
    return json(await planning.runScenario(cookie, parsed.data));
  });
}
