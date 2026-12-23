import { vi } from "vitest";
import { ApplicationFailure } from "@/modules/access/application/access";

/** Every handler in src/app/api, discovered from disk: a new route enters the contract by existing. */
const modules = import.meta.glob<Record<string, unknown>>(
  "/src/app/api/**/route.ts",
);
export const httpMethods = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
export type HttpMethod = (typeof httpMethods)[number];
export const mutations: readonly HttpMethod[] = [
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
];
export type Handler = (request: Request, context: unknown) => Promise<Response>;
export interface RouteHandler {
  path: string;
  method: HttpMethod;
  handler: Handler;
}
const routePath = (file: string) =>
  file.replace("/src/app", "").replace(/\/route\.ts$/, "");

export async function allHandlers(): Promise<RouteHandler[]> {
  const found: RouteHandler[] = [];
  for (const [file, load] of Object.entries(modules)) {
    const route = await load();
    for (const method of httpMethods)
      if (typeof route[method] === "function")
        found.push({
          path: routePath(file),
          method,
          handler: route[method] as Handler,
        });
  }
  return found.sort((a, b) =>
    `${a.path} ${a.method}`.localeCompare(`${b.path} ${b.method}`),
  );
}

export const origin = "http://vintilha.test";
export const sessionCookie = "synthetic-session=abc";
export const syntheticId = "11111111-1111-4111-8111-111111111111";

/** Dynamic segments get a synthetic value, both in the URL and in the handler's context. */
export function requestFor(
  { path, method }: Pick<RouteHandler, "path" | "method">,
  options: {
    headers?: Record<string, string>;
    body?: string | null;
    /** Omits the Origin a browser would send on a same-origin mutation. */
    sameOrigin?: boolean;
  } = {},
) {
  const url = path
    .replace(/\[\.\.\.all\]/u, "get-session")
    .replace(/\[[^\]]+\]/gu, syntheticId);
  const mutating = mutations.includes(method);
  const body = options.body === undefined ? "{}" : options.body;
  return new Request(`${origin}${url}`, {
    method,
    headers: {
      ...(mutating && options.sameOrigin !== false ? { origin } : {}),
      ...(mutating && body !== null
        ? { "content-type": "application/json" }
        : {}),
      ...options.headers,
    },
    ...(mutating && body !== null ? { body } : {}),
  });
}
export function contextFor(path: string) {
  const params: Record<string, string | string[]> = {};
  for (const [, spread, name] of path.matchAll(/\[(\.\.\.)?([^\]]+)\]/gu))
    params[name!] = spread ? ["get-session"] : syntheticId;
  return { params: Promise.resolve(params) };
}

export interface ServiceCall {
  service: string;
  method: string;
  args: unknown[];
}
/**
 * Stands in for the composed application. `behaviour` decides what a use case does; every call is
 * recorded, so a test can prove a handler stopped before reaching one or how it reached one.
 */
export function fakeApplication(
  access: Record<string, unknown>,
  behaviour: (call: ServiceCall) => unknown = () => ({}),
) {
  const calls: ServiceCall[] = [];
  const limits = {
    take: vi.fn(async () => {}),
    clear: vi.fn(async () => {}),
  };
  const app = new Proxy({ access, limits } as Record<string, unknown>, {
    get(target, service) {
      if (typeof service !== "string" || service === "then") return undefined;
      if (service in target) return target[service];
      return new Proxy(
        {},
        {
          get(_, method) {
            if (typeof method !== "string" || method === "then")
              return undefined;
            return (...args: unknown[]) => {
              const call = { service, method, args };
              calls.push(call);
              return behaviour(call);
            };
          },
        },
      );
    },
  });
  return { app, calls, limits };
}
export const deny = (code: ApplicationFailure["code"]) =>
  vi.fn(async () => {
    throw new ApplicationFailure(code);
  });
