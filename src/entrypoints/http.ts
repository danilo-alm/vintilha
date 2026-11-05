import "server-only";
import { NextResponse } from "next/server";
import { ApplicationFailure } from "@/modules/access/application/access";

export function json(body: unknown, code = 200) {
  return NextResponse.json(body, {
    status: code,
    headers: { "Cache-Control": "private, no-store" },
  });
}
export async function readJson(
  request: Request,
  limit = 4096,
): Promise<unknown> {
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    throw new ApplicationFailure("invalid");
  const reader = request.body?.getReader();
  if (!reader) throw new ApplicationFailure("invalid");
  let body = "",
    size = 0;
  const decoder = new TextDecoder();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new ApplicationFailure("invalid");
      }
      body += decoder.decode(value, { stream: true });
    }
    return JSON.parse(body + decoder.decode());
  } catch {
    throw new ApplicationFailure("invalid");
  } finally {
    reader.releaseLock();
  }
}
