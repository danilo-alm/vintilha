import { privateHttp } from "@/entrypoints/application";
import { json } from "@/entrypoints/http";
import { fileResponse } from "@/entrypoints/reports-export";

type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, context: Context) {
  return privateHttp(request, false, async ({ attachments }, cookie) => {
    const { attachment, bytes } = await attachments.download(
      cookie,
      (await context.params).id,
    );
    return fileResponse(bytes, attachment.contentType, attachment.fileName);
  });
}
export async function DELETE(request: Request, context: Context) {
  return privateHttp(request, true, async ({ attachments }, cookie) =>
    json(await attachments.remove(cookie, (await context.params).id)),
  );
}
