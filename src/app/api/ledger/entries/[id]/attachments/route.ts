import { privateHttp } from "@/entrypoints/application";
import { json } from "@/entrypoints/http";
import { attachmentLimit } from "@/modules/attachments/application/attachments";
import { ApplicationFailure } from "@/modules/access/application/access";

type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, context: Context) {
  return privateHttp(request, false, async ({ attachments }, cookie) =>
    json({
      attachments: await attachments.list(cookie, (await context.params).id),
    }),
  );
}
export async function POST(request: Request, context: Context) {
  return privateHttp(request, true, async ({ attachments }, cookie) => {
    // Refused from the declared size, before the body is buffered.
    if (
      Number(request.headers.get("content-length") ?? 0) >
      attachmentLimit + 4096
    )
      throw new ApplicationFailure("invalid");
    const file = (await request.formData()).get("file");
    if (!(file instanceof File)) throw new ApplicationFailure("invalid");
    return json({
      attachment: await attachments.upload(cookie, (await context.params).id, {
        name: file.name,
        type: file.type,
        bytes: new Uint8Array(await file.arrayBuffer()),
      }),
    });
  });
}
