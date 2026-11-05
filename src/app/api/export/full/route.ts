import { privateHttp } from "@/entrypoints/application";
import { fileResponse } from "@/entrypoints/reports-export";

export async function GET(request: Request) {
  return privateHttp(request, false, async ({ fullExport }, cookie) => {
    const data = await fullExport.build(cookie);
    return fileResponse(
      JSON.stringify(data, null, 2),
      "application/json; charset=utf-8",
      `vintilha-export-${data.generatedAt.slice(0, 10)}.json`,
    );
  });
}
