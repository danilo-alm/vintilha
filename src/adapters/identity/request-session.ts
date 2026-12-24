import { AsyncLocalStorage } from "node:async_hooks";

/**
 * How long one check of the session answers for the rest of the same request. A slow request (a
 * file, a provider) checks again, so a revoked session stops being accepted within this time.
 */
export const sessionReuseMs = 5000;

interface Checked<T> {
  owner: T;
  at: number;
  again: () => Promise<T>;
}
interface RequestSession {
  open: boolean;
  checked: Map<string, Checked<unknown>>;
}
const scope = new AsyncLocalStorage<RequestSession>();

/**
 * Runs one request checking its session at the start and again at the end, instead of around every
 * read. The answer only leaves when the last check passes, so a session revoked meanwhile gets
 * nothing. Writes are not covered: `TenantDatabase` always checks again just before a commit.
 */
export async function withRequestSession<T>(operation: () => Promise<T>) {
  const request: RequestSession = { open: true, checked: new Map() };
  try {
    const result = await scope.run(request, operation);
    request.open = false;
    await Promise.all(
      [...request.checked.values()].map((item) => item.again()),
    );
    return result;
  } finally {
    // Work that outlives the request (a stream) goes back to checking every time.
    request.open = false;
  }
}

/** The owner this request already confirmed for `key`, or the answer of a new check. */
export async function sessionOwner<T>(
  key: string,
  check: () => Promise<T>,
  { fresh = false }: { fresh?: boolean } = {},
): Promise<T> {
  const request = scope.getStore();
  const known = request?.checked.get(key) as Checked<T> | undefined;
  if (
    !fresh &&
    request?.open &&
    known &&
    performance.now() - known.at < sessionReuseMs
  )
    return known.owner;
  const at = performance.now();
  const owner = await check();
  if (request?.open) request.checked.set(key, { owner, at, again: check });
  return owner;
}
