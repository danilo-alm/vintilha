import { z } from "zod";
import { ApplicationFailure } from "@/modules/access/application/access";
import { labelSchema } from "@/modules/transactions/application/validation";
import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return privateHttp(request, true, async ({ ledger }, cookie) => {
    const input = z
      .object({ version: z.number().int().positive(), details: labelSchema })
      .strict()
      .safeParse(await readJson(request));
    if (!input.success) throw new ApplicationFailure("invalid");
    return json({
      label: await ledger.saveLabel(
        cookie,
        input.data.details,
        (await context.params).id,
        input.data.version,
      ),
    });
  });
}
export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return privateHttp(request, true, async ({ ledger }, cookie) =>
    json(
      await ledger.removeLabel(
        cookie,
        (await context.params).id,
        await readJson(request),
      ),
    ),
  );
}
