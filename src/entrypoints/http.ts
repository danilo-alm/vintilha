import "server-only";
import { NextResponse } from "next/server";
import {
  ApplicationFailure,
  isApplicationFailure,
} from "@/modules/access/application/access";
import type { FailureCode } from "@/modules/access/contracts/failures";
import type { RateLimitFailure } from "@/modules/limits/limits";

export function json(body: unknown, code = 200) {
  return NextResponse.json(body, {
    status: code,
    headers: { "Cache-Control": "private, no-store" },
  });
}
const failureStatus: Record<FailureCode, number> = {
  invalid: 400,
  unauthenticated: 401,
  forbidden: 403,
  passwordChangeRequired: 403,
  notFound: 404,
  conflict: 409,
  capacity: 429,
  rateLimited: 429,
  serviceUnavailable: 503,
};
/** The one mapping from a failure to HTTP. Anything unexpected is opaque. */
export function failureResponse(error: unknown, extra?: object) {
  if (!isApplicationFailure(error)) return json({ error: "unavailable" }, 503);
  const response = json(
    { error: error.code, ...extra },
    failureStatus[error.code],
  );
  if (error.code === "rateLimited")
    response.headers.set(
      "Retry-After",
      String((error as RateLimitFailure).retryAfter),
    );
  return response;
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
